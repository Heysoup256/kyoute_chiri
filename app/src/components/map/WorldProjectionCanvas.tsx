import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { CircleDot, Compass, Info, LocateFixed, Plane } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CountryData,
  GeoCountryProperties,
  MapColorMode,
} from '../../types/schema_v1';
import {
  AGRICULTURE_COLORS,
  KOPPEN_13_COLORS,
  LANGUAGE_COLORS,
  OROGENIC_COLORS,
  RANK_FILL_COLORS,
  RELIGION_COLORS,
  normalizeKoppen13,
} from '../../utils/constants';
import { CountryFlag } from '../common/CountryFlag';

export type MapProjectionId =
  | 'mercator'
  | 'globe'
  | 'azimuthal_eq'
  | 'mollweide'
  | 'sinusoidal'
  | 'goode';

export type CustomProjectionId = Exclude<MapProjectionId, 'mercator' | 'globe'>;

interface WorldProjectionCanvasProps {
  projection: CustomProjectionId;
  countriesGeoJson: FeatureCollection<Geometry, GeoCountryProperties>;
  countriesData: Record<string, CountryData>;
  mapColorMode: MapColorMode;
  selectedIso3: string | null;
  highlightedIso3s: string[] | null;
  markedIso3s: string[];
  onSelectCountry: (iso3: string, fallbackNameEn?: string) => void;
}

interface AzimuthalCenterPreset {
  id: string;
  label: string;
  lon: number;
  lat: number;
}

const AZIMUTHAL_PRESETS: AzimuthalCenterPreset[] = [
  { id: 'tokyo', label: '東京', lon: 139.69, lat: 35.69 },
  { id: 'london', label: 'ロンドン', lon: -0.13, lat: 51.51 },
  { id: 'ny', label: 'NY', lon: -74.01, lat: 40.71 },
  { id: 'singapore', label: 'シンガポール', lon: 103.82, lat: 1.35 },
  { id: 'sydney', label: 'シドニー', lon: 151.21, lat: -33.87 },
  { id: 'north_pole', label: '北極点', lon: 135, lat: 89.8 },
  { id: 'south_pole', label: '南極点', lon: 0, lat: -89.8 },
];

interface GreatCirclePreset {
  id: string;
  label: string;
  from: [number, number];
  to: [number, number];
}

const GREAT_CIRCLE_PRESETS: GreatCirclePreset[] = [
  { id: 'tyo_ny', label: '東京 ⇔ NY', from: [139.69, 35.69], to: [-74.01, 40.71] },
  { id: 'tyo_lon', label: '東京 ⇔ ロンドン', from: [139.69, 35.69], to: [-0.13, 51.51] },
  { id: 'tyo_sao', label: '東京 ⇔ サンパウロ', from: [139.69, 35.69], to: [-46.63, -23.55] },
  { id: 'syd_scl', label: 'シドニー ⇔ サンティアゴ', from: [151.21, -33.87], to: [-70.65, -33.45] },
];

const PROJECTION_GUIDE: Record<
  CustomProjectionId,
  { name: string; propertyBadge: string; description: string }
> = {
  azimuthal_eq: {
    name: '正距方位図法（Azimuthal Equidistant）',
    propertyBadge: '中心からの距離・方位が正確',
    description:
      '中心からの距離と方位角が正しく、中心と任意地点を結ぶ大圏航路（最短経路）が必ず直線になる。航空路線図・北極中心図で共テ頻出。',
  },
  mollweide: {
    name: 'モルワイデ図法（Mollweide）',
    propertyBadge: '正積図法（面積が正確）',
    description:
      '全地球が2:1の楕円形に収まる正積図法。極も長さを持つサンソン図法と異なり両極が点ではなく滑らかな楕円弧に近く、高緯度の形崩れを抑える。',
  },
  sinusoidal: {
    name: 'サンソン図法（Sinusoidal）',
    propertyBadge: '正積図法（面積・緯線長が正確）',
    description:
      '各緯線が正弦曲線（サインカーブ）で結ばれ、赤道上と中央経線上は正角かつすべての緯線上の縮尺が正しい。低緯度表現に優れるが高緯度斜め歪みが大きい。',
  },
  goode: {
    name: 'グード図法（ホモロサイン断裂図法）',
    propertyBadge: '正積図法＋大陸形状を優先保存',
    description:
      '緯度40°44′を境に低緯度はサンソン図法・高緯度はモルワイデ図法を接続し、海洋部に断裂を入れて主要大陸のゆがみを最小化した面積分布図の定番。',
  },
};

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const EARTH_RADIUS_KM = 6371;
const GOODE_BREAK_LAT = 40.73666;
const GOODE_Y_OFFSET = 0.7634097 - 0.7109889;

interface GoodeLobe {
  id: string;
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
  cm: number;
}

const GOODE_LOBES: GoodeLobe[] = [
  { id: 'n_am', lonMin: -180, lonMax: -40, latMin: 0, latMax: 89.5, cm: -100 },
  { id: 'n_eu', lonMin: -40, lonMax: 180, latMin: 0, latMax: 89.5, cm: 30 },
  { id: 's_pac', lonMin: -180, lonMax: -100, latMin: -89.5, latMax: 0, cm: -140 },
  { id: 's_sa', lonMin: -100, lonMax: -20, latMin: -89.5, latMax: 0, cm: -60 },
  { id: 's_af', lonMin: -20, lonMax: 80, latMin: -89.5, latMax: 0, cm: 20 },
  { id: 's_au', lonMin: 80, lonMax: 180, latMin: -89.5, latMax: 0, cm: 140 },
];

function solveMollweideTheta(latRad: number): number {
  const target = Math.PI * Math.sin(latRad);
  if (Math.abs(latRad) >= Math.PI / 2 - 1e-6) {
    return latRad >= 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  let theta = latRad;
  for (let i = 0; i < 8; i += 1) {
    const denom = 2 + 2 * Math.cos(2 * theta);
    if (Math.abs(denom) < 1e-10) break;
    const dTheta = -(2 * theta + Math.sin(2 * theta) - target) / denom;
    theta += dTheta;
    if (Math.abs(dTheta) < 1e-8) break;
  }
  return Math.max(-Math.PI / 2, Math.min(Math.PI / 2, theta));
}

function projectMollweide(lonDeg: number, latDeg: number, cmDeg = 0): [number, number] {
  const lam = (lonDeg - cmDeg) * DEG2RAD;
  const phi = Math.max(-89.8, Math.min(89.8, latDeg)) * DEG2RAD;
  const theta = solveMollweideTheta(phi);
  const x = ((2 * Math.SQRT2) / Math.PI) * lam * Math.cos(theta);
  const y = Math.SQRT2 * Math.sin(theta);
  return [cmDeg * DEG2RAD * ((2 * Math.SQRT2) / Math.PI) + x, y];
}

function projectSinusoidal(lonDeg: number, latDeg: number, cmDeg = 0): [number, number] {
  const lam = (lonDeg - cmDeg) * DEG2RAD;
  const phi = Math.max(-89.8, Math.min(89.8, latDeg)) * DEG2RAD;
  return [cmDeg * DEG2RAD + lam * Math.cos(phi), phi];
}

function projectGoodeInLobe(lonDeg: number, latDeg: number, cmDeg: number): [number, number] {
  const cLat = Math.max(-89.8, Math.min(89.8, latDeg));
  const lam = (lonDeg - cmDeg) * DEG2RAD;
  const cmRad = cmDeg * DEG2RAD;
  if (Math.abs(cLat) <= GOODE_BREAK_LAT) {
    const phi = cLat * DEG2RAD;
    return [cmRad + lam * Math.cos(phi), phi];
  }
  const phi = cLat * DEG2RAD;
  const theta = solveMollweideTheta(phi);
  const x = cmRad + ((2 * Math.SQRT2) / Math.PI) * lam * Math.cos(theta);
  const yRaw = Math.SQRT2 * Math.sin(theta);
  const y = cLat >= 0 ? yRaw - GOODE_Y_OFFSET : yRaw + GOODE_Y_OFFSET;
  return [x, y];
}

function projectAzimuthalEq(
  lonDeg: number,
  latDeg: number,
  lon0Deg: number,
  lat0Deg: number,
): [number, number] {
  const lam = lonDeg * DEG2RAD;
  const phi = Math.max(-89.9, Math.min(89.9, latDeg)) * DEG2RAD;
  const lam0 = lon0Deg * DEG2RAD;
  const phi0 = Math.max(-89.9, Math.min(89.9, lat0Deg)) * DEG2RAD;

  const sinP0 = Math.sin(phi0);
  const cosP0 = Math.cos(phi0);
  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);
  const dLam = lam - lam0;
  const cosC = Math.max(-1, Math.min(1, sinP0 * sinP + cosP0 * cosP * Math.cos(dLam)));
  const c = Math.acos(cosC);
  if (c < 1e-6) return [0, 0];

  const vx = cosP * Math.sin(dLam);
  const vy = cosP0 * sinP - sinP0 * cosP * Math.cos(dLam);
  const norm = Math.hypot(vx, vy);
  if (norm < 1e-9) {
    return [0, -c];
  }
  return [(c * vx) / norm, (c * vy) / norm];
}

function inverseAzimuthalEq(
  nx: number,
  ny: number,
  lon0Deg: number,
  lat0Deg: number,
): [number, number] | null {
  const c = Math.hypot(nx, ny);
  if (c > Math.PI) return null;
  if (c < 1e-6) return [lon0Deg, lat0Deg];
  const phi0 = lat0Deg * DEG2RAD;
  const lam0 = lon0Deg * DEG2RAD;
  const sinC = Math.sin(c);
  const cosC = Math.cos(c);
  const sinP0 = Math.sin(phi0);
  const cosP0 = Math.cos(phi0);

  const phi = Math.asin(Math.max(-1, Math.min(1, cosC * sinP0 + (ny * sinC * cosP0) / c)));
  const lam = lam0 + Math.atan2(nx * sinC, c * cosP0 * cosC - ny * sinP0 * sinC);
  let lonDeg = lam * RAD2DEG;
  lonDeg = ((((lonDeg + 180) % 360) + 360) % 360) - 180;
  return [lonDeg, phi * RAD2DEG];
}

/** Sutherland-Hodgman 2D polygon clip against lon/lat axis-aligned box */
function clipRingToBox(
  ring: number[][],
  lonMin: number,
  lonMax: number,
  latMin: number,
  latMax: number,
): [number, number][] {
  if (ring.length < 3) return [];
  let poly: [number, number][] = ring.map((pt) => [pt[0], pt[1]]);
  // Remove duplicated closing vertex for clean clipping
  if (
    poly.length > 2 &&
    Math.abs(poly[0][0] - poly[poly.length - 1][0]) < 1e-6 &&
    Math.abs(poly[0][1] - poly[poly.length - 1][1]) < 1e-6
  ) {
    poly = poly.slice(0, -1);
  }

  const clipEdge = (
    pts: [number, number][],
    inside: (p: [number, number]) => boolean,
    intersect: (a: [number, number], b: [number, number]) => [number, number],
  ): [number, number][] => {
    if (pts.length === 0) return [];
    const out: [number, number][] = [];
    let prev = pts[pts.length - 1];
    let prevIn = inside(prev);
    for (const cur of pts) {
      const curIn = inside(cur);
      if (curIn) {
        if (!prevIn) out.push(intersect(prev, cur));
        out.push(cur);
      } else if (prevIn) {
        out.push(intersect(prev, cur));
      }
      prev = cur;
      prevIn = curIn;
    }
    return out;
  };

  poly = clipEdge(
    poly,
    (p) => p[0] >= lonMin,
    (a, b) => {
      const t = (lonMin - a[0]) / (b[0] - a[0] || 1e-12);
      return [lonMin, a[1] + t * (b[1] - a[1])];
    },
  );
  poly = clipEdge(
    poly,
    (p) => p[0] <= lonMax,
    (a, b) => {
      const t = (lonMax - a[0]) / (b[0] - a[0] || 1e-12);
      return [lonMax, a[1] + t * (b[1] - a[1])];
    },
  );
  poly = clipEdge(
    poly,
    (p) => p[1] >= latMin,
    (a, b) => {
      const t = (latMin - a[1]) / (b[1] - a[1] || 1e-12);
      return [a[0] + t * (b[0] - a[0]), latMin];
    },
  );
  poly = clipEdge(
    poly,
    (p) => p[1] <= latMax,
    (a, b) => {
      const t = (latMax - a[1]) / (b[1] - a[1] || 1e-12);
      return [a[0] + t * (b[0] - a[0]), latMax];
    },
  );
  return poly;
}

function greatCircleDistanceKm(a: [number, number], b: [number, number]): number {
  const phi1 = a[1] * DEG2RAD;
  const phi2 = b[1] * DEG2RAD;
  const dPhi = (b[1] - a[1]) * DEG2RAD;
  const dLam = (b[0] - a[0]) * DEG2RAD;
  const s =
    Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

function sampleGreatCirclePoints(
  a: [number, number],
  b: [number, number],
  steps = 64,
): [number, number][] {
  const lat1 = a[1] * DEG2RAD;
  const lon1 = a[0] * DEG2RAD;
  const lat2 = b[1] * DEG2RAD;
  const lon2 = b[0] * DEG2RAD;
  const d =
    2 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin((lat2 - lat1) / 2) ** 2 +
            Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2,
        ),
      ),
    );
  if (d < 1e-6) return [a, b];
  const sinD = Math.sin(d);
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / sinD;
    const B = Math.sin(f * d) / sinD;
    const x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
    const y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
    const z = A * Math.sin(lat1) + B * Math.sin(lat2);
    const lat = Math.atan2(z, Math.hypot(x, y)) * RAD2DEG;
    const lon = Math.atan2(y, x) * RAD2DEG;
    pts.push([lon, lat]);
  }
  return pts;
}

function buildTissotCircleLonLat(
  cLonDeg: number,
  cLatDeg: number,
  angularRadiusDeg = 5.5,
  segments = 24,
): [number, number][] {
  const phi0 = cLatDeg * DEG2RAD;
  const lam0 = cLonDeg * DEG2RAD;
  const delta = angularRadiusDeg * DEG2RAD;
  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i += 1) {
    const brng = (i / segments) * Math.PI * 2;
    const phi = Math.asin(
      Math.max(
        -1,
        Math.min(
          1,
          Math.sin(phi0) * Math.cos(delta) + Math.cos(phi0) * Math.sin(delta) * Math.cos(brng),
        ),
      ),
    );
    const lam =
      lam0 +
      Math.atan2(
        Math.sin(brng) * Math.sin(delta) * Math.cos(phi0),
        Math.cos(delta) - Math.sin(phi0) * Math.sin(phi),
      );
    let lonDeg = lam * RAD2DEG;
    lonDeg = ((((lonDeg + 180) % 360) + 360) % 360) - 180;
    pts.push([lonDeg, phi * RAD2DEG]);
  }
  return pts;
}

function resolveCountryFill(
  props: GeoCountryProperties,
  country: CountryData | undefined,
  mode: MapColorMode,
  markedSet: Set<string>,
): string {
  if (mode === 'marked') {
    return markedSet.has(props.iso3) ? '#f59e0b' : '#e2e8f0';
  }
  if (mode === 'plain') {
    return country && !country.isBasicEntry ? '#c7d2fe' : '#e2e8f0';
  }
  if (mode === 'heatmap') {
    const r = country?.examSummary?.rank;
    return r ? RANK_FILL_COLORS[r] : '#cbd5e1';
  }
  if (mode === 'koppen') {
    const k = normalizeKoppen13(props.koppenMain ?? '');
    return KOPPEN_13_COLORS[k] ?? '#cbd5e1';
  }
  if (mode === 'agriculture') {
    return AGRICULTURE_COLORS[props.agricultureMain ?? ''] ?? '#94a3b8';
  }
  if (mode === 'religion') {
    return RELIGION_COLORS[props.religionMain ?? ''] ?? '#94a3b8';
  }
  if (mode === 'language') {
    return LANGUAGE_COLORS[props.languageFamilyMain ?? ''] ?? '#94a3b8';
  }
  if (mode === 'orogenic') {
    const belts = country?.nature?.orogenicBelts ?? [];
    if (belts.some((b) => b.includes('新期'))) return OROGENIC_COLORS['新期造山帯（環太平洋・アルプス＝ヒマラヤ）'];
    if (belts.some((b) => b.includes('古期'))) return OROGENIC_COLORS['古期造山帯'];
    return '#16a34a';
  }
  if (mode === 'population_density') {
    const d = props.populationDensity ?? -1;
    if (d < 0) return '#e2e8f0';
    if (d < 10) return '#fef9c3';
    if (d < 50) return '#fde047';
    if (d < 150) return '#fb923c';
    if (d < 300) return '#f97316';
    if (d < 600) return '#dc2626';
    return '#7f1d1d';
  }
  if (mode === 'gdp_per_capita') {
    const g = props.gdpPerCapitaUsd ?? -1;
    if (g < 0) return '#e2e8f0';
    if (g < 2000) return '#fef2f2';
    if (g < 6000) return '#fde68a';
    if (g < 15000) return '#86efac';
    if (g < 30000) return '#2dd4bf';
    if (g < 50000) return '#2563eb';
    return '#312e81';
  }
  if (mode === 'precipitation') {
    const p = props.annualPrecipMm ?? -1;
    if (p < 0) return '#e2e8f0';
    if (p < 250) return '#fef3c7';
    if (p < 500) return '#d9f99d';
    if (p < 1000) return '#67e8f9';
    if (p < 1500) return '#38bdf8';
    if (p < 2000) return '#2563eb';
    return '#1e3a8a';
  }
  if (mode === 'elevation') {
    const e = props.meanElevationM ?? 0;
    if (e < 200) return '#86efac';
    if (e < 500) return '#bef264';
    if (e < 1000) return '#fde047';
    if (e < 1500) return '#fdba74';
    if (e < 2500) return '#d97706';
    return '#7c2d12';
  }
  return '#cbd5e1';
}

function getRings(feat: Feature<Geometry, GeoCountryProperties>): number[][][] {
  const geom = feat.geometry;
  if (!geom) return [];
  if (geom.type === 'Polygon') {
    return geom.coordinates[0] ? [geom.coordinates[0]] : [];
  }
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates.map((p) => p[0]).filter((r) => Boolean(r && r.length >= 3));
  }
  return [];
}

export function WorldProjectionCanvas({
  projection,
  countriesGeoJson,
  countriesData,
  mapColorMode,
  selectedIso3,
  highlightedIso3s,
  markedIso3s,
  onSelectCountry,
}: WorldProjectionCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pickBufferRef = useRef<{
    w: number;
    h: number;
    data: Uint8ClampedArray;
  } | null>(null);

  const [size, setSize] = useState<{ w: number; h: number }>({ w: 960, h: 560 });
  const [azCenter, setAzCenter] = useState<{ lon: number; lat: number; label: string }>({
    lon: 139.69,
    lat: 35.69,
    label: '東京',
  });
  const [azClickMode, setAzClickMode] = useState<'detail' | 'recenter'>('detail');
  const [showTissot, setShowTissot] = useState<boolean>(false);
  const [showGraticule, setShowGraticule] = useState<boolean>(true);
  const [gcPresetId, setGcPresetId] = useState<string>('none');
  const [hoveredCountry, setHoveredCountry] = useState<{
    iso3: string;
    nameJa: string;
    x: number;
    y: number;
  } | null>(null);

  const markedSet = useMemo(() => new Set(markedIso3s), [markedIso3s]);
  const highlightSet = useMemo(
    () => (highlightedIso3s ? new Set(highlightedIso3s) : null),
    [highlightedIso3s],
  );

  // Assign deterministic 1..N index for offscreen color picking (avoid RGB collisions)
  const featureRecords = useMemo(() => {
    const isoById = new Map<number, { iso3: string; nameEn: string; nameJa: string }>();
    const feats = countriesGeoJson.features.map((feat, idx) => {
      const id = idx + 1;
      const iso3 = feat.properties.iso3;
      const nameJa =
        countriesData[iso3]?.nameJa ?? feat.properties.nameJaNe ?? feat.properties.nameEn ?? iso3;
      isoById.set(id, { iso3, nameEn: feat.properties.nameEn ?? '', nameJa });
      return { id, feat, iso3, nameJa, rings: getRings(feat) };
    });
    return { feats, isoById };
  }, [countriesGeoJson, countriesData]);

  // Responsive canvas observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.max(320, el.clientWidth);
      const h = Math.max(260, el.clientHeight);
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mapper = useMemo(() => {
    const padX = 24;
    const padTop = 58;
    const padBot = 62;
    const availW = Math.max(180, size.w - padX * 2);
    const availH = Math.max(140, size.h - padTop - padBot);
    const cx = size.w / 2;
    const cy = padTop + availH / 2;

    if (projection === 'azimuthal_eq') {
      const radiusPx = Math.max(80, Math.min(availW, availH) / 2 - 4);
      const scale = radiusPx / Math.PI;
      return {
        toCanvas: (nx: number, ny: number): [number, number] => [cx + nx * scale, cy - ny * scale],
        radiusPx,
        scale,
        cx,
        cy,
        maxJumpPx: radiusPx * 0.92,
      };
    }

    const halfDomainX = projection === 'mollweide' ? 2 * Math.SQRT2 : Math.PI;
    const halfDomainY = projection === 'mollweide' ? Math.SQRT2 : Math.PI / 2;
    const scale = Math.min(availW / (halfDomainX * 2), availH / (halfDomainY * 2));
    return {
      toCanvas: (nx: number, ny: number): [number, number] => [cx + nx * scale, cy - ny * scale],
      radiusPx: halfDomainY * scale,
      scale,
      cx,
      cy,
      maxJumpPx: scale * halfDomainX * 0.7,
    };
  }, [projection, size]);

  const projectLonLat = useCallback(
    (lonDeg: number, latDeg: number, lobeCm?: number): [number, number] => {
      if (projection === 'azimuthal_eq') {
        return projectAzimuthalEq(lonDeg, latDeg, azCenter.lon, azCenter.lat);
      }
      if (projection === 'mollweide') {
        return projectMollweide(lonDeg, latDeg, 0);
      }
      if (projection === 'sinusoidal') {
        return projectSinusoidal(lonDeg, latDeg, 0);
      }
      const cm =
        lobeCm !== undefined
          ? lobeCm
          : (GOODE_LOBES.find(
              (lb) =>
                lonDeg >= lb.lonMin &&
                lonDeg <= lb.lonMax &&
                latDeg >= lb.latMin &&
                latDeg <= lb.latMax,
            )?.cm ?? 0);
      return projectGoodeInLobe(lonDeg, latDeg, cm);
    },
    [projection, azCenter],
  );

  // Main render + Offscreen pick buffer build
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { w, h } = size;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pickCanvas = document.createElement('canvas');
    pickCanvas.width = w;
    pickCanvas.height = h;
    const pCtx = pickCanvas.getContext('2d', { willReadFrequently: true });
    if (!pCtx) return;
    pCtx.imageSmoothingEnabled = false;
    pCtx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h);

    // Helper: draw ocean/map boundary per projection
    const traceOceanBoundary = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.beginPath();
      if (projection === 'azimuthal_eq') {
        targetCtx.arc(mapper.cx, mapper.cy, mapper.radiusPx, 0, Math.PI * 2);
      } else if (projection === 'mollweide' || projection === 'sinusoidal') {
        const pts: [number, number][] = [];
        for (let lat = -89.8; lat <= 89.8; lat += 3) {
          const [nx, ny] = projectLonLat(180, lat);
          pts.push(mapper.toCanvas(nx, ny));
        }
        for (let lat = 89.8; lat >= -89.8; lat -= 3) {
          const [nx, ny] = projectLonLat(-180, lat);
          pts.push(mapper.toCanvas(nx, ny));
        }
        pts.forEach(([px, py], i) => (i === 0 ? targetCtx.moveTo(px, py) : targetCtx.lineTo(px, py)));
        targetCtx.closePath();
      } else {
        // Goode: draw 6 lobe subpaths as single filled ocean mask
        for (const lb of GOODE_LOBES) {
          const sub: [number, number][] = [];
          for (let lon = lb.lonMin; lon <= lb.lonMax; lon += 10) {
            const [nx, ny] = projectGoodeInLobe(lon, lb.latMin, lb.cm);
            sub.push(mapper.toCanvas(nx, ny));
          }
          for (let lat = lb.latMin; lat <= lb.latMax; lat += 4) {
            const [nx, ny] = projectGoodeInLobe(lb.lonMax, lat, lb.cm);
            sub.push(mapper.toCanvas(nx, ny));
          }
          for (let lon = lb.lonMax; lon >= lb.lonMin; lon -= 10) {
            const [nx, ny] = projectGoodeInLobe(lon, lb.latMax, lb.cm);
            sub.push(mapper.toCanvas(nx, ny));
          }
          for (let lat = lb.latMax; lat >= lb.latMin; lat -= 4) {
            const [nx, ny] = projectGoodeInLobe(lb.lonMin, lat, lb.cm);
            sub.push(mapper.toCanvas(nx, ny));
          }
          sub.forEach(([px, py], i) => (i === 0 ? targetCtx.moveTo(px, py) : targetCtx.lineTo(px, py)));
          targetCtx.closePath();
        }
      }
    };

    // Fill ocean background inside globe/lobes
    traceOceanBoundary(ctx);
    ctx.fillStyle = '#dbeafe';
    ctx.fill();

    // Clip countries inside globe boundary
    ctx.save();
    traceOceanBoundary(ctx);
    ctx.clip();

    // Draw countries (and simultaneous offscreen pick colors)
    const traceProjectedPoly = (
      targetCtx: CanvasRenderingContext2D,
      ring: number[][],
      lobeCm?: number,
    ): boolean => {
      if (ring.length < 3) return false;
      targetCtx.beginPath();
      let prevPx: [number, number] | null = null;
      let validCount = 0;
      for (let i = 0; i < ring.length; i += 1) {
        const pt = ring[i];
        const [nx, ny] =
          lobeCm !== undefined
            ? projectGoodeInLobe(pt[0], pt[1], lobeCm)
            : projectLonLat(pt[0], pt[1]);
        const curPx = mapper.toCanvas(nx, ny);
        if (
          prevPx &&
          projection === 'azimuthal_eq' &&
          Math.hypot(curPx[0] - prevPx[0], curPx[1] - prevPx[1]) > mapper.maxJumpPx
        ) {
          targetCtx.moveTo(curPx[0], curPx[1]);
        } else if (i === 0) {
          targetCtx.moveTo(curPx[0], curPx[1]);
        } else {
          targetCtx.lineTo(curPx[0], curPx[1]);
        }
        prevPx = curPx;
        validCount += 1;
      }
      if (validCount >= 3) {
        targetCtx.closePath();
        return true;
      }
      return false;
    };

    for (const rec of featureRecords.feats) {
      const fill = resolveCountryFill(
        rec.feat.properties,
        countriesData[rec.iso3],
        mapColorMode,
        markedSet,
      );
      const isSelected = selectedIso3 === rec.iso3;
      const isHighlight = highlightSet ? highlightSet.has(rec.iso3) : false;

      // Encode id into RGB (bit-packed 24-bit integer)
      const r = (rec.id >> 16) & 255;
      const g = (rec.id >> 8) & 255;
      const b = rec.id & 255;
      const pickRgb = `rgb(${r},${g},${b})`;

      const drawOneRing = (pts: number[][], lobeCm?: number) => {
        if (traceProjectedPoly(ctx, pts, lobeCm)) {
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = isSelected ? '#312e81' : isHighlight ? '#0284c7' : '#64748b';
          ctx.lineWidth = isSelected ? 2.1 : isHighlight ? 1.8 : 0.55;
          ctx.stroke();
        }
        if (traceProjectedPoly(pCtx, pts, lobeCm)) {
          pCtx.fillStyle = pickRgb;
          pCtx.fill();
        }
      };

      for (const ring of rec.rings) {
        if (projection === 'goode') {
          for (const lb of GOODE_LOBES) {
            const clipped = clipRingToBox(ring, lb.lonMin, lb.lonMax, lb.latMin, lb.latMax);
            if (clipped.length >= 3) {
              drawOneRing(clipped, lb.cm);
            }
          }
        } else {
          drawOneRing(ring);
        }
      }
    }

    // Graticules (30-deg meridians & parallels + special latitudes)
    if (showGraticule) {
      const drawLonLatLine = (
        pts: [number, number][],
        color: string,
        width: number,
        dash: number[],
        lobeCm?: number,
      ) => {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.setLineDash(dash);
        let prev: [number, number] | null = null;
        for (let i = 0; i < pts.length; i += 1) {
          const [nx, ny] =
            lobeCm !== undefined
              ? projectGoodeInLobe(pts[i][0], pts[i][1], lobeCm)
              : projectLonLat(pts[i][0], pts[i][1]);
          const px = mapper.toCanvas(nx, ny);
          if (
            !prev ||
            Math.hypot(px[0] - prev[0], px[1] - prev[1]) > mapper.maxJumpPx
          ) {
            ctx.moveTo(px[0], px[1]);
          } else {
            ctx.lineTo(px[0], px[1]);
          }
          prev = px;
        }
        ctx.stroke();
        ctx.setLineDash([]);
      };

      const latLines: { lat: number; color: string; width: number; dash: number[] }[] = [
        { lat: 0, color: 'rgba(225,29,72,0.55)', width: 1.4, dash: [] },
        { lat: 23.436, color: 'rgba(217,119,6,0.45)', width: 1, dash: [4, 4] },
        { lat: -23.436, color: 'rgba(217,119,6,0.45)', width: 1, dash: [4, 4] },
        { lat: 66.564, color: 'rgba(217,119,6,0.45)', width: 1, dash: [4, 4] },
        { lat: -66.564, color: 'rgba(217,119,6,0.45)', width: 1, dash: [4, 4] },
        { lat: 30, color: 'rgba(71,85,105,0.22)', width: 0.7, dash: [] },
        { lat: 60, color: 'rgba(71,85,105,0.22)', width: 0.7, dash: [] },
        { lat: -30, color: 'rgba(71,85,105,0.22)', width: 0.7, dash: [] },
        { lat: -60, color: 'rgba(71,85,105,0.22)', width: 0.7, dash: [] },
      ];

      if (projection === 'goode') {
        for (const lb of GOODE_LOBES) {
          for (const ll of latLines) {
            if (ll.lat < lb.latMin || ll.lat > lb.latMax) continue;
            const pts: [number, number][] = [];
            for (let lon = lb.lonMin; lon <= lb.lonMax; lon += 5) pts.push([lon, ll.lat]);
            drawLonLatLine(pts, ll.color, ll.width, ll.dash, lb.cm);
          }
          for (let lon = -180; lon <= 180; lon += 30) {
            if (lon < lb.lonMin || lon > lb.lonMax) continue;
            const pts: [number, number][] = [];
            for (let lat = lb.latMin; lat <= lb.latMax; lat += 4) pts.push([lon, lat]);
            drawLonLatLine(
              pts,
              lon === 0 ? 'rgba(51,65,85,0.48)' : 'rgba(71,85,105,0.2)',
              lon === 0 ? 1.1 : 0.7,
              lon === 0 ? [3, 3] : [],
              lb.cm,
            );
          }
        }
      } else {
        for (const ll of latLines) {
          const pts: [number, number][] = [];
          for (let lon = -180; lon <= 180; lon += 5) pts.push([lon, ll.lat]);
          drawLonLatLine(pts, ll.color, ll.width, ll.dash);
        }
        for (let lon = -150; lon <= 180; lon += 30) {
          const pts: [number, number][] = [];
          for (let lat = -88; lat <= 88; lat += 4) pts.push([lon, lat]);
          drawLonLatLine(
            pts,
            lon === 0 ? 'rgba(51,65,85,0.48)' : 'rgba(71,85,105,0.2)',
            lon === 0 ? 1.1 : 0.7,
            lon === 0 ? [3, 3] : [],
          );
        }
      }
    }

    // Azimuthal concentric distance rings (5,000 / 10,000 / 15,000 km) & radial azimuth lines
    if (projection === 'azimuthal_eq') {
      const distRings = [
        { km: 5000, label: '5,000km' },
        { km: 10000, label: '10,000km' },
        { km: 15000, label: '15,000km' },
      ];
      ctx.save();
      for (const dr of distRings) {
        const angRad = dr.km / EARTH_RADIUS_KM;
        const rPx = angRad * mapper.scale;
        ctx.beginPath();
        ctx.arc(mapper.cx, mapper.cy, rPx, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(79,70,229,0.36)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(49,46,129,0.75)';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(dr.label, mapper.cx + 4, mapper.cy - rPx + 11);
      }
      // Azimuth radial lines every 45 deg
      for (let deg = 0; deg < 360; deg += 45) {
        const rad = deg * DEG2RAD;
        ctx.beginPath();
        ctx.moveTo(mapper.cx, mapper.cy);
        ctx.lineTo(
          mapper.cx + mapper.radiusPx * Math.cos(rad),
          mapper.cy + mapper.radiusPx * Math.sin(rad),
        );
        ctx.strokeStyle = 'rgba(79,70,229,0.16)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      // Center pin
      ctx.beginPath();
      ctx.arc(mapper.cx, mapper.cy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#4f46e5';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // Tissot Indicatrix (distortion visualization circles)
    if (showTissot) {
      ctx.save();
      for (const cLat of [-60, -30, 0, 30, 60]) {
        for (let cLon = -150; cLon <= 150; cLon += 60) {
          const pts = buildTissotCircleLonLat(cLon, cLat, 5.2, 24);
          let lobeCm: number | undefined;
          if (projection === 'goode') {
            lobeCm = GOODE_LOBES.find(
              (lb) =>
                cLon >= lb.lonMin &&
                cLon <= lb.lonMax &&
                cLat >= lb.latMin &&
                cLat <= lb.latMax,
            )?.cm;
            if (lobeCm === undefined) continue;
          }
          ctx.beginPath();
          let prev: [number, number] | null = null;
          let broken = false;
          for (let i = 0; i < pts.length; i += 1) {
            const p = pts[i];
            if (
              projection !== 'azimuthal_eq' &&
              prev &&
              Math.abs(p[0] - pts[i - 1][0]) > 180
            ) {
              broken = true;
              break;
            }
            const [nx, ny] =
              lobeCm !== undefined
                ? projectGoodeInLobe(p[0], p[1], lobeCm)
                : projectLonLat(p[0], p[1]);
            const px = mapper.toCanvas(nx, ny);
            if (prev && Math.hypot(px[0] - prev[0], px[1] - prev[1]) > mapper.maxJumpPx * 0.65) {
              broken = true;
              break;
            }
            if (i === 0) ctx.moveTo(px[0], px[1]);
            else ctx.lineTo(px[0], px[1]);
            prev = px;
          }
          if (!broken) {
            ctx.closePath();
            ctx.fillStyle = 'rgba(225, 29, 72, 0.22)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(190, 18, 60, 0.72)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // Great Circle preset path
    const gcPreset = GREAT_CIRCLE_PRESETS.find((g) => g.id === gcPresetId);
    if (gcPreset) {
      const gcPts = sampleGreatCirclePoints(gcPreset.from, gcPreset.to, 72);
      ctx.save();
      ctx.beginPath();
      let prev: [number, number] | null = null;
      for (let i = 0; i < gcPts.length; i += 1) {
        const [lon, lat] = gcPts[i];
        const [nx, ny] = projectLonLat(lon, lat);
        const px = mapper.toCanvas(nx, ny);
        if (!prev || Math.hypot(px[0] - prev[0], px[1] - prev[1]) > mapper.maxJumpPx * 0.5) {
          ctx.moveTo(px[0], px[1]);
        } else {
          ctx.lineTo(px[0], px[1]);
        }
        prev = px;
      }
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      for (const endPt of [gcPreset.from, gcPreset.to]) {
        const [nx, ny] = projectLonLat(endPt[0], endPt[1]);
        const [px, py] = mapper.toCanvas(nx, ny);
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#e11d48';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore(); // pop ocean clip

    // Crisp outer border of projection frame
    traceOceanBoundary(ctx);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();

    const imgData = pCtx.getImageData(0, 0, w, h);
    pickBufferRef.current = { w, h, data: imgData.data };
  }, [
    projection,
    size,
    mapper,
    featureRecords,
    countriesData,
    mapColorMode,
    markedSet,
    selectedIso3,
    highlightSet,
    showGraticule,
    showTissot,
    gcPresetId,
    projectLonLat,
  ]);

  const lookupIdAtPoint = (clientX: number, clientY: number): { id: number; x: number; y: number } | null => {
    const canvas = canvasRef.current;
    const buf = pickBufferRef.current;
    if (!canvas || !buf) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(clientX - rect.left);
    const y = Math.floor(clientY - rect.top);
    if (x < 0 || y < 0 || x >= buf.w || y >= buf.h) return null;
    const off = (y * buf.w + x) * 4;
    if (buf.data[off + 3] < 200) return { id: 0, x, y };
    const id = (buf.data[off] << 16) | (buf.data[off + 1] << 8) | buf.data[off + 2];
    return { id, x, y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = lookupIdAtPoint(e.clientX, e.clientY);
    if (!hit || hit.id === 0) {
      setHoveredCountry(null);
      return;
    }
    const info = featureRecords.isoById.get(hit.id);
    if (!info) {
      setHoveredCountry(null);
      return;
    }
    setHoveredCountry({ iso3: info.iso3, nameJa: info.nameJa, x: hit.x, y: hit.y });
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (projection === 'azimuthal_eq' && azClickMode === 'recenter') {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const nx = (x - mapper.cx) / mapper.scale;
      const ny = (mapper.cy - y) / mapper.scale;
      const lonLat = inverseAzimuthalEq(nx, ny, azCenter.lon, azCenter.lat);
      if (lonLat) {
        const hit = lookupIdAtPoint(e.clientX, e.clientY);
        const cName = hit && hit.id > 0 ? featureRecords.isoById.get(hit.id)?.nameJa : undefined;
        setAzCenter({
          lon: Number(lonLat[0].toFixed(2)),
          lat: Number(lonLat[1].toFixed(2)),
          label: cName
            ? `${cName} (${lonLat[1].toFixed(0)}°, ${lonLat[0].toFixed(0)}°)`
            : `${lonLat[1].toFixed(1)}°, ${lonLat[0].toFixed(1)}°`,
        });
      }
      return;
    }

    const hit = lookupIdAtPoint(e.clientX, e.clientY);
    if (!hit || hit.id === 0) return;
    const info = featureRecords.isoById.get(hit.id);
    if (info && info.iso3 !== 'UNK') {
      onSelectCountry(info.iso3, info.nameEn);
    }
  };

  const guide = PROJECTION_GUIDE[projection];
  const gcPreset = GREAT_CIRCLE_PRESETS.find((g) => g.id === gcPresetId);
  const gcDistKm = gcPreset
    ? Math.round(greatCircleDistanceKm(gcPreset.from, gcPreset.to))
    : null;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-slate-100 select-none"
    >
      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoveredCountry(null)}
        onClick={handleClick}
        className={`h-full w-full ${
          projection === 'azimuthal_eq' && azClickMode === 'recenter'
            ? 'cursor-crosshair'
            : hoveredCountry
              ? 'cursor-pointer'
              : 'cursor-default'
        }`}
      />

      {/* 右上：図法オプション（正距方位中心地 / テイソー歪み円 / 大圏航路） */}
      <div className="absolute right-3 top-14 z-10 flex max-w-[340px] flex-col items-end gap-1.5 md:top-3">
        <div className="flex flex-wrap justify-end gap-1 rounded-xl border border-slate-200 bg-white/95 p-1.5 shadow-md backdrop-blur-xs text-[11px]">
          <button
            type="button"
            onClick={() => setShowTissot((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-bold transition ${
              showTissot
                ? 'border-rose-500 bg-rose-50 text-rose-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="各地点の面積・角度の歪みを小円（ティソー指示楕円）で表示"
          >
            <CircleDot className="h-3.5 w-3.5" />
            歪み円
          </button>
          <button
            type="button"
            onClick={() => setShowGraticule((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-bold transition ${
              showGraticule
                ? 'border-indigo-400 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            経緯線
          </button>
          <select
            value={gcPresetId}
            onChange={(e) => setGcPresetId(e.target.value)}
            aria-label="大圏航路オーバーレイ"
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="none">大圏航路: なし</option>
            {GREAT_CIRCLE_PRESETS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </div>

        {gcPreset && gcDistKm !== null && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/95 px-2.5 py-1 text-[11px] font-extrabold text-rose-900 shadow-xs">
            <Plane className="h-3.5 w-3.5 text-rose-600" />
            {gcPreset.label} 大圏距離：約 {gcDistKm.toLocaleString()} km
          </div>
        )}

        {projection === 'azimuthal_eq' && (
          <div className="w-full rounded-xl border border-indigo-200 bg-white/95 p-2 shadow-md backdrop-blur-xs text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-extrabold text-indigo-900">
                中心：{azCenter.label}
              </span>
              <button
                type="button"
                onClick={() =>
                  setAzClickMode((m) => (m === 'detail' ? 'recenter' : 'detail'))
                }
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                  azClickMode === 'recenter'
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                }`}
              >
                <LocateFixed className="h-3 w-3" />
                {azClickMode === 'recenter' ? '地図クリックで中心変更中' : 'クリックで中心変更'}
              </button>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {AZIMUTHAL_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setAzCenter({ lon: p.lon, lat: p.lat, label: p.label })}
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition ${
                    azCenter.label === p.label
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ホバーツールチップ */}
      {hoveredCountry && (
        <div
          className="pointer-events-none absolute z-20 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 shadow-md backdrop-blur-xs"
          style={{
            left: Math.min(size.w - 190, Math.max(8, hoveredCountry.x + 12)),
            top: Math.max(8, hoveredCountry.y - 34),
          }}
        >
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
            <CountryFlag iso3={hoveredCountry.iso3} nameJa={hoveredCountry.nameJa} size="xs" />
            <span>{hoveredCountry.nameJa}</span>
          </div>
        </div>
      )}

      {/* 下部：図法解説＆共テ出題ポイントカード */}
      <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 w-[calc(100%-24px)] max-w-2xl -translate-x-1/2">
        <div className="pointer-events-auto rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-md backdrop-blur-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-black text-slate-900">
              <Info className="h-3.5 w-3.5 text-indigo-600" />
              {guide.name}
            </span>
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800">
              {guide.propertyBadge}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-600">{guide.description}</p>
        </div>
      </div>
    </div>
  );
}
