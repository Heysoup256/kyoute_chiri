import type { Feature, FeatureCollection, Geometry } from 'geojson';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Compass,
  Info,
  LocateFixed,
  Plane,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CountryData, GeoCountryProperties } from '../../types/schema_v1';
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
  selectedIso3: string | null;
  mobileBottomOffsetVh?: number;
  onChangeProjection: (next: CustomProjectionId) => void;
  onCloseProjection: () => void;
  onSelectCountry: (iso3: string, fallbackNameEn?: string) => void;
}

const CUSTOM_PROJECTION_TABS: { id: CustomProjectionId; label: string }[] = [
  { id: 'azimuthal_eq', label: '正距方位' },
  { id: 'mollweide', label: 'モルワイデ' },
  { id: 'sinusoidal', label: 'サンソン' },
  { id: 'goode', label: 'グード' },
];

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
  { id: 'north_pole', label: '北極点', lon: 135, lat: 89.99 },
  { id: 'south_pole', label: '南極点', lon: 0, lat: -89.99 },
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
const MIN_PROJ_ZOOM = 0.75;
const MAX_PROJ_ZOOM = 8;
const GOODE_BREAK_LAT = 40.73666;
const GOODE_Y_OFFSET = 0.7634097 - 0.7109889;

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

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

type Vec3 = [number, number, number];

interface AzimuthalBasis {
  c0: Vec3;
  east: Vec3;
  north: Vec3;
}

function lonLatToVec3(lonDeg: number, latDeg: number): Vec3 {
  const clampedLat = Math.max(-90, Math.min(90, latDeg));
  const phi = clampedLat * DEG2RAD;
  const lam = lonDeg * DEG2RAD;
  const cosP = Math.cos(phi);
  return [cosP * Math.cos(lam), cosP * Math.sin(lam), Math.sin(phi)];
}

function buildAzimuthalBasis(lon0Deg: number, lat0Deg: number): AzimuthalBasis {
  const phi0 = Math.max(-89.999, Math.min(89.999, lat0Deg)) * DEG2RAD;
  const lam0 = lon0Deg * DEG2RAD;
  const sinP0 = Math.sin(phi0);
  const cosP0 = Math.cos(phi0);
  const sinL0 = Math.sin(lam0);
  const cosL0 = Math.cos(lam0);
  return {
    c0: [cosP0 * cosL0, cosP0 * sinL0, sinP0],
    east: [-sinL0, cosL0, 0],
    north: [-sinP0 * cosL0, -sinP0 * sinL0, cosP0],
  };
}

function projectAzimuthalVec(u: Vec3, basis: AzimuthalBasis): [number, number] {
  const cosC = Math.max(
    -1,
    Math.min(1, u[0] * basis.c0[0] + u[1] * basis.c0[1] + u[2] * basis.c0[2]),
  );
  const c = Math.acos(cosC);
  if (c < 1e-7) return [0, 0];
  const vx = u[0] * basis.east[0] + u[1] * basis.east[1] + u[2] * basis.east[2];
  const vy = u[0] * basis.north[0] + u[1] * basis.north[1] + u[2] * basis.north[2];
  const norm = Math.hypot(vx, vy);
  if (norm < 1e-12) {
    return [0, -c];
  }
  return [(c * vx) / norm, (c * vy) / norm];
}

function projectAzimuthalRing(
  vecRing: Vec3[],
  basis: AzimuthalBasis,
  toCanvas: (nx: number, ny: number) => [number, number],
  radiusPx: number,
): { pts: [number, number][]; isAntipodeInverted: boolean } | null {
  const n = vecRing.length;
  if (n < 3) return null;
  const projs = vecRing.map((v) => projectAzimuthalVec(v, basis));
  const pts: [number, number][] = [toCanvas(projs[0][0], projs[0][1])];

  const subdivide = (
    va: Vec3,
    pa: [number, number],
    vb: Vec3,
    pb: [number, number],
    depth: number,
  ) => {
    const dist = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    if (dist > 0.22 && depth < 8) {
      const mx = va[0] + vb[0];
      const my = va[1] + vb[1];
      const mz = va[2] + vb[2];
      const mlen = Math.hypot(mx, my, mz);
      if (mlen > 1e-9) {
        const vm: Vec3 = [mx / mlen, my / mlen, mz / mlen];
        const pm = projectAzimuthalVec(vm, basis);
        subdivide(va, pa, vm, pm, depth + 1);
        subdivide(vm, pm, vb, pb, depth + 1);
        return;
      }
    }
    pts.push(toCanvas(pb[0], pb[1]));
  };

  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    subdivide(vecRing[i], projs[i], vecRing[j], projs[j], 0);
  }

  if (pts.length < 3) return null;
  let signedSum = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    signedSum += p1[0] * p2[1] - p2[0] * p1[1];
  }
  const absArea = Math.abs(signedSum) * 0.5;
  const isAntipodeInverted = absArea > 0.5 * Math.PI * radiusPx * radiusPx;
  return { pts, isAntipodeInverted };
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
  selectedIso3,
  mobileBottomOffsetVh = 0,
  onChangeProjection,
  onCloseProjection,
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
  const [optionsState, setOptionsState] = useState<{ open: boolean; forIso3: string | null }>({
    open: false,
    forIso3: selectedIso3,
  });
  const optionsOpen = optionsState.open && optionsState.forIso3 === selectedIso3;
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [viewState, setViewState] = useState<{
    zoom: number;
    panX: number;
    panY: number;
    forProj: CustomProjectionId;
  }>({ zoom: 1, panX: 0, panY: 0, forProj: projection });
  const zoom = viewState.forProj === projection ? viewState.zoom : 1;
  const panX = viewState.forProj === projection ? viewState.panX : 0;
  const panY = viewState.forProj === projection ? viewState.panY : 0;
  const [isInteracting, setIsInteracting] = useState<boolean>(false);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    startCenter: { x: number; y: number };
    startDist: number;
    startZoom: number;
    startPanX: number;
    startPanY: number;
    hadMultiTouch: boolean;
  } | null>(null);
  const didDragRef = useRef<boolean>(false);
  const [hoveredCountry, setHoveredCountry] = useState<{
    iso3: string;
    nameJa: string;
    x: number;
    y: number;
  } | null>(null);

  // Assign deterministic 1..N index for offscreen color picking (avoid RGB collisions)
  const featureRecords = useMemo(() => {
    const isoById = new Map<number, { iso3: string; nameEn: string; nameJa: string }>();
    const feats = countriesGeoJson.features.map((feat, idx) => {
      const id = idx + 1;
      const iso3 = feat.properties.iso3;
      const nameJa =
        countriesData[iso3]?.nameJa ?? feat.properties.nameJaNe ?? feat.properties.nameEn ?? iso3;
      isoById.set(id, { iso3, nameEn: feat.properties.nameEn ?? '', nameJa });
      const rings = getRings(feat);
      const vecRings = rings.map((ring) => {
        const vecs = ring.map((pt) => lonLatToVec3(pt[0], pt[1]));
        if (
          vecs.length > 3 &&
          Math.abs(ring[0][0] - ring[ring.length - 1][0]) < 1e-6 &&
          Math.abs(ring[0][1] - ring[ring.length - 1][1]) < 1e-6
        ) {
          vecs.pop();
        }
        return vecs;
      });
      return { id, feat, iso3, nameJa, rings, vecRings };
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
    const padLeft = 16;
    const padRight = projection === 'azimuthal_eq' ? 16 : 52;
    const padTop = 44;
    const isMobileSheetVisible = size.w < 768 && mobileBottomOffsetVh > 0;
    const sheetPx =
      isMobileSheetVisible && typeof window !== 'undefined'
        ? (window.innerHeight * mobileBottomOffsetVh) / 100
        : 0;
    const padBot = isMobileSheetVisible ? Math.min(size.h * 0.65, sheetPx + 16) : 40;
    const availW = Math.max(180, size.w - padLeft - padRight);
    const availH = Math.max(120, size.h - padTop - padBot);
    const baseCx = padLeft + availW / 2;
    const baseCy = padTop + availH / 2;
    const cx = baseCx + panX;
    const cy = baseCy + panY;

    if (projection === 'azimuthal_eq') {
      const baseRadiusPx = Math.max(76, Math.min(availW, availH) / 2 - 4);
      const radiusPx = baseRadiusPx * zoom;
      const scale = radiusPx / Math.PI;
      return {
        toCanvas: (nx: number, ny: number): [number, number] => [cx + nx * scale, cy - ny * scale],
        baseRadiusPx,
        radiusPx,
        scale,
        baseCx,
        baseCy,
        cx,
        cy,
        maxJumpPx: radiusPx * 0.92,
      };
    }

    const halfDomainX = projection === 'mollweide' ? 2 * Math.SQRT2 : Math.PI;
    const halfDomainY = projection === 'mollweide' ? Math.SQRT2 : Math.PI / 2;
    const baseScale = Math.min(availW / (halfDomainX * 2), availH / (halfDomainY * 2));
    const scale = baseScale * zoom;
    const radiusPx = halfDomainY * scale;
    return {
      toCanvas: (nx: number, ny: number): [number, number] => [cx + nx * scale, cy - ny * scale],
      baseRadiusPx: halfDomainY * baseScale,
      radiusPx,
      scale,
      baseCx,
      baseCy,
      cx,
      cy,
      maxJumpPx: scale * halfDomainX * 0.7,
    };
  }, [projection, size, mobileBottomOffsetVh, zoom, panX, panY]);

  const clampPan = useCallback(
    (px: number, py: number, targetZoom: number): [number, number] => {
      const maxX = size.w * 0.45 + mapper.baseRadiusPx * targetZoom * 0.95;
      const maxY = size.h * 0.45 + mapper.baseRadiusPx * targetZoom * 0.95;
      return [Math.max(-maxX, Math.min(maxX, px)), Math.max(-maxY, Math.min(maxY, py))];
    },
    [size.w, size.h, mapper.baseRadiusPx],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * 0.0014);
      setHoveredCountry(null);
      setViewState((prev) => {
        const curZoom = prev.forProj === projection ? prev.zoom : 1;
        const curPanX = prev.forProj === projection ? prev.panX : 0;
        const curPanY = prev.forProj === projection ? prev.panY : 0;
        const nextZoom = Math.max(MIN_PROJ_ZOOM, Math.min(MAX_PROJ_ZOOM, curZoom * factor));
        const ratio = nextZoom / Math.max(0.01, curZoom);
        const oldCx = mapper.baseCx + curPanX;
        const oldCy = mapper.baseCy + curPanY;
        const rawPanX = mx - mapper.baseCx - (mx - oldCx) * ratio;
        const rawPanY = my - mapper.baseCy - (my - oldCy) * ratio;
        const [cPanX, cPanY] = clampPan(rawPanX, rawPanY, nextZoom);
        return { zoom: nextZoom, panX: cPanX, panY: cPanY, forProj: projection };
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [projection, mapper.baseCx, mapper.baseCy, clampPan]);

  const azBasis = useMemo(
    () => buildAzimuthalBasis(azCenter.lon, azCenter.lat),
    [azCenter.lon, azCenter.lat],
  );

  const projectLonLat = useCallback(
    (lonDeg: number, latDeg: number, lobeCm?: number): [number, number] => {
      if (projection === 'azimuthal_eq') {
        return projectAzimuthalVec(lonLatToVec3(lonDeg, latDeg), azBasis);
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
    [projection, azBasis],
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

    const pCtx = isInteracting
      ? null
      : (() => {
          const pickCanvas = document.createElement('canvas');
          pickCanvas.width = w;
          pickCanvas.height = h;
          const p = pickCanvas.getContext('2d', { willReadFrequently: true });
          if (p) {
            p.imageSmoothingEnabled = false;
            p.clearRect(0, 0, w, h);
          }
          return p;
        })();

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

    if (pCtx) {
      pCtx.save();
      traceOceanBoundary(pCtx);
      pCtx.clip();
    }

    // Draw countries (and simultaneous offscreen pick colors)
    const traceProjectedPoly = (
      targetCtx: CanvasRenderingContext2D,
      ring: number[][],
      lobeCm?: number,
    ): boolean => {
      if (ring.length < 3) return false;
      targetCtx.beginPath();
      let validCount = 0;
      for (let i = 0; i < ring.length; i += 1) {
        const pt = ring[i];
        const [nx, ny] =
          lobeCm !== undefined
            ? projectGoodeInLobe(pt[0], pt[1], lobeCm)
            : projectLonLat(pt[0], pt[1]);
        const curPx = mapper.toCanvas(nx, ny);
        if (i === 0) {
          targetCtx.moveTo(curPx[0], curPx[1]);
        } else {
          targetCtx.lineTo(curPx[0], curPx[1]);
        }
        validCount += 1;
      }
      if (validCount >= 3) {
        targetCtx.closePath();
        return true;
      }
      return false;
    };

    const tracePtsPoly = (targetCtx: CanvasRenderingContext2D, pts: [number, number][]) => {
      targetCtx.beginPath();
      for (let i = 0; i < pts.length; i += 1) {
        if (i === 0) targetCtx.moveTo(pts[i][0], pts[i][1]);
        else targetCtx.lineTo(pts[i][0], pts[i][1]);
      }
      targetCtx.closePath();
    };

    const traceAntipodeInvertedPoly = (
      targetCtx: CanvasRenderingContext2D,
      pts: [number, number][],
    ) => {
      targetCtx.beginPath();
      targetCtx.arc(mapper.cx, mapper.cy, mapper.radiusPx + 2, 0, Math.PI * 2);
      for (let i = 0; i < pts.length; i += 1) {
        if (i === 0) targetCtx.moveTo(pts[i][0], pts[i][1]);
        else targetCtx.lineTo(pts[i][0], pts[i][1]);
      }
      targetCtx.closePath();
    };

    for (const rec of featureRecords.feats) {
      const isSelected = selectedIso3 === rec.iso3;
      const fill = isSelected ? '#c7d2fe' : '#dce8d6';

      // Encode id into RGB (bit-packed 24-bit integer)
      const r = (rec.id >> 16) & 255;
      const g = (rec.id >> 8) & 255;
      const b = rec.id & 255;
      const pickRgb = `rgb(${r},${g},${b})`;

      const strokeCol = isSelected ? '#312e81' : '#64748b';
      const strokeW = isSelected ? 2.0 : 0.55;

      const drawOneRing = (pts: number[][], lobeCm?: number) => {
        if (traceProjectedPoly(ctx, pts, lobeCm)) {
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = strokeW;
          ctx.stroke();
        }
        if (pCtx && traceProjectedPoly(pCtx, pts, lobeCm)) {
          pCtx.fillStyle = pickRgb;
          pCtx.fill();
        }
      };

      if (projection === 'azimuthal_eq') {
        for (const vRing of rec.vecRings) {
          const res = projectAzimuthalRing(vRing, azBasis, mapper.toCanvas, mapper.radiusPx);
          if (!res) continue;
          if (res.isAntipodeInverted) {
            traceAntipodeInvertedPoly(ctx, res.pts);
            ctx.fillStyle = fill;
            ctx.fill('evenodd');

            tracePtsPoly(ctx, res.pts);
            ctx.strokeStyle = strokeCol;
            ctx.lineWidth = strokeW;
            ctx.stroke();

            if (pCtx) {
              traceAntipodeInvertedPoly(pCtx, res.pts);
              pCtx.fillStyle = pickRgb;
              pCtx.fill('evenodd');
            }
          } else {
            tracePtsPoly(ctx, res.pts);
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.strokeStyle = strokeCol;
            ctx.lineWidth = strokeW;
            ctx.stroke();

            if (pCtx) {
              tracePtsPoly(pCtx, res.pts);
              pCtx.fillStyle = pickRgb;
              pCtx.fill();
            }
          }
        }
      } else if (projection === 'goode') {
        for (const ring of rec.rings) {
          for (const lb of GOODE_LOBES) {
            const clipped = clipRingToBox(ring, lb.lonMin, lb.lonMax, lb.latMin, lb.latMax);
            if (clipped.length >= 3) {
              drawOneRing(clipped, lb.cm);
            }
          }
        }
      } else {
        for (const ring of rec.rings) {
          drawOneRing(ring);
        }
      }
    }

    if (pCtx) {
      pCtx.restore();
    }

    // Graticules (30-deg meridians & parallels + special latitudes)
    if (showGraticule) {
      const jumpLimit =
        projection === 'azimuthal_eq' ? mapper.radiusPx * 0.35 : mapper.maxJumpPx;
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
            Math.hypot(px[0] - prev[0], px[1] - prev[1]) > jumpLimit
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

    // 各図法の投影座標に正確に一致する緯度目盛りラベルを描画
    const drawLatPill = (
      x: number,
      y: number,
      label: string,
      kind: 'equator' | 'special' | 'grid',
    ) => {
      ctx.font = 'bold 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(label).width;
      const boxW = Math.ceil(tw + 8);
      const boxH = 14;
      const bx = Math.max(4, Math.min(w - boxW - 4, x));
      const by = y - boxH / 2;
      fillRoundedRect(ctx, bx, by, boxW, boxH, 3);
      if (kind === 'equator') {
        ctx.fillStyle = 'rgba(225, 29, 72, 0.92)';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
      } else if (kind === 'special') {
        ctx.fillStyle = 'rgba(255, 251, 235, 0.94)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.65)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = '#92400e';
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = '#475569';
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 4, y + 0.5);
    };

    if (projection === 'azimuthal_eq') {
      // 正距方位では実際の赤道線上の見やすい位置に赤道ラベルを1点表示
      let bestPt: [number, number] | null = null;
      let bestScore = -Infinity;
      for (let lon = -180; lon < 180; lon += 4) {
        const [nx, ny] = projectAzimuthalVec(lonLatToVec3(lon, 0), azBasis);
        const c = Math.hypot(nx, ny);
        if (c > Math.PI - 0.04) continue;
        const [px, py] = mapper.toCanvas(nx, ny);
        if (px < 24 || px > w - 56 || py < 48 || py > h - 48) continue;
        // 右側・中央寄りを優先
        const score = px - Math.abs(py - mapper.cy) * 0.4;
        if (score > bestScore) {
          bestScore = score;
          bestPt = [px, py];
        }
      }
      if (bestPt) {
        drawLatPill(bestPt[0] + 4, bestPt[1], '赤道 0°', 'equator');
      }
    } else {
      const latDefs: {
        lat: number;
        label: string;
        kind: 'equator' | 'special' | 'grid';
        priority: number;
      }[] = [
        { lat: 0, label: '赤道 0°', kind: 'equator', priority: 3 },
        { lat: 30, label: '30°N', kind: 'grid', priority: 2 },
        { lat: -30, label: '30°S', kind: 'grid', priority: 2 },
        { lat: 60, label: '60°N', kind: 'grid', priority: 2 },
        { lat: -60, label: '60°S', kind: 'grid', priority: 2 },
        { lat: 23.436, label: '23.4°N', kind: 'special', priority: 1 },
        { lat: -23.436, label: '23.4°S', kind: 'special', priority: 1 },
      ];
      const candidates = latDefs
        .filter((d) => d.kind === 'equator' || showGraticule)
        .sort((a, b) => b.priority - a.priority);
      const placedYs: number[] = [];
      for (const d of candidates) {
        const [nx, ny] =
          projection === 'goode'
            ? projectGoodeInLobe(180, d.lat, d.lat >= 0 ? 30 : 140)
            : projectLonLat(180, d.lat);
        const [px, py] = mapper.toCanvas(nx, ny);
        if (px < 0 || px > w - 4 || py < 44 || py > h - 38) continue;
        if (placedYs.some((uy) => Math.abs(uy - py) < 15)) continue;
        placedYs.push(py);
        drawLatPill(px + 4, py, d.label, d.kind);
      }
    }

    ctx.restore();

    if (pCtx) {
      const imgData = pCtx.getImageData(0, 0, w, h);
      pickBufferRef.current = { w, h, data: imgData.data };
    }
  }, [
    projection,
    size,
    mapper,
    featureRecords,
    selectedIso3,
    showGraticule,
    showTissot,
    gcPresetId,
    azBasis,
    isInteracting,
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

  const resetGestureFromPointers = () => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length === 0) {
      gestureRef.current = null;
      setIsInteracting(false);
      return;
    }
    if (pts.length === 1) {
      gestureRef.current = {
        startCenter: { x: pts[0].x, y: pts[0].y },
        startDist: 0,
        startZoom: zoom,
        startPanX: panX,
        startPanY: panY,
        hadMultiTouch: gestureRef.current?.hadMultiTouch ?? false,
      };
      return;
    }
    const [a, b] = pts;
    gestureRef.current = {
      startCenter: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      startDist: Math.max(10, Math.hypot(b.x - a.x, b.y - a.y)),
      startZoom: zoom,
      startPanX: panX,
      startPanY: panY,
      hadMultiTouch: true,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture error
    }
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const wasEmpty = activePointersRef.current.size === 0;
    if (wasEmpty) {
      didDragRef.current = false;
    }
    activePointersRef.current.set(e.pointerId, { x, y });
    if (activePointersRef.current.size >= 2) {
      didDragRef.current = true;
      setIsInteracting(true);
      setHoveredCountry(null);
    }
    resetGestureFromPointers();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas && activePointersRef.current.has(e.pointerId)) {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      activePointersRef.current.set(e.pointerId, { x, y });
      const pts = Array.from(activePointersRef.current.values());
      const g = gestureRef.current;
      if (g && pts.length >= 2) {
        const [a, b] = pts;
        const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const dist = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
        const nextZoom = Math.max(
          MIN_PROJ_ZOOM,
          Math.min(MAX_PROJ_ZOOM, g.startZoom * (dist / Math.max(10, g.startDist))),
        );
        const ratio = nextZoom / Math.max(0.01, g.startZoom);
        const oldCx = mapper.baseCx + g.startPanX;
        const oldCy = mapper.baseCy + g.startPanY;
        const rawPanX = center.x - mapper.baseCx - (g.startCenter.x - oldCx) * ratio;
        const rawPanY = center.y - mapper.baseCy - (g.startCenter.y - oldCy) * ratio;
        const [cPanX, cPanY] = clampPan(rawPanX, rawPanY, nextZoom);
        didDragRef.current = true;
        setIsInteracting(true);
        setViewState({ zoom: nextZoom, panX: cPanX, panY: cPanY, forProj: projection });
        return;
      }
      if (g && pts.length === 1) {
        const dx = pts[0].x - g.startCenter.x;
        const dy = pts[0].y - g.startCenter.y;
        if (!didDragRef.current && Math.hypot(dx, dy) > 5) {
          didDragRef.current = true;
          setIsInteracting(true);
          setHoveredCountry(null);
        }
        if (didDragRef.current) {
          const [cPanX, cPanY] = clampPan(g.startPanX + dx, g.startPanY + dy, g.startZoom);
          setViewState({ zoom: g.startZoom, panX: cPanX, panY: cPanY, forProj: projection });
        }
        return;
      }
    }

    if (e.pointerType === 'touch') return;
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

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.delete(e.pointerId);
      resetGestureFromPointers();
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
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
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={() => setHoveredCountry(null)}
        onClick={handleClick}
        className={`h-full w-full touch-none ${
          isInteracting
            ? 'cursor-grabbing'
            : projection === 'azimuthal_eq' && azClickMode === 'recenter'
              ? 'cursor-crosshair'
              : hoveredCountry
                ? 'cursor-pointer'
                : 'cursor-grab'
        }`}
      />

      {/* 左上：通常地図へ戻るボタン（図法紹介ビュー専用） */}
      <div className="absolute left-2.5 top-2.5 z-10 md:left-3 md:top-3">
        <button
          type="button"
          onClick={onCloseProjection}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-800 shadow-md backdrop-blur-xs transition hover:bg-slate-50 md:px-3 md:py-2 md:text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-indigo-600" />
          <span>通常地図</span>
        </button>
      </div>

      {/* 右上：コンパクトトグルピル */}
      <div className="absolute right-2.5 top-2.5 z-10 flex flex-col items-end gap-1 sm:flex-row sm:items-center md:right-3 md:top-3">
        {projection === 'azimuthal_eq' && azClickMode === 'recenter' && (
          <button
            type="button"
            onClick={() => setAzClickMode('detail')}
            className="order-2 inline-flex items-center gap-1 rounded-xl border border-indigo-500 bg-indigo-600 px-2.5 py-1 text-[10.5px] font-bold text-white shadow-md transition hover:bg-indigo-700 sm:order-1 sm:py-1.5 sm:text-[11px]"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            <span>中心変更中（解除）</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setOptionsState({ open: !optionsOpen, forIso3: selectedIso3 })}
          className={`order-1 inline-flex items-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-bold shadow-md backdrop-blur-xs transition sm:order-2 md:px-2.5 ${
            optionsOpen
              ? 'border-indigo-400 bg-indigo-50/95 text-indigo-800'
              : 'border-slate-200 bg-white/95 text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          <span className="max-w-[115px] truncate sm:max-w-[155px]">
            {projection === 'azimuthal_eq' ? `中心: ${azCenter.label}` : '図法設定'}
          </span>
          {optionsOpen ? <ChevronUp className="h-3.5 w-3.5 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
        </button>
      </div>

      {/* 図法オプション展開パネル（スマホ時はz-50オーバーレイ、PC時は右上ドロップダウン） */}
      {optionsOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/20 md:hidden"
            onClick={() => setOptionsState({ open: false, forIso3: selectedIso3 })}
          />
          <div className="fixed left-2.5 right-2.5 top-14 z-50 max-h-[68vh] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-white/95 p-2.5 text-[11px] shadow-xl backdrop-blur-xs md:absolute md:left-auto md:right-3 md:top-12 md:z-20 md:w-[310px]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
              <span className="font-extrabold text-slate-800">図法の紹介・オプション</span>
              <button
                type="button"
                onClick={() => setOptionsState({ open: false, forIso3: selectedIso3 })}
                aria-label="図法オプションを閉じる"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
              {CUSTOM_PROJECTION_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeProjection(tab.id)}
                  className={`rounded-md px-1 py-1 text-[10.5px] font-extrabold transition ${
                    projection === tab.id
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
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
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold text-slate-700 focus:border-indigo-500 focus:outline-none"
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
              <div className="inline-flex w-full items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/95 px-2.5 py-1 text-[11px] font-extrabold text-rose-900">
                <Plane className="h-3.5 w-3.5 text-rose-600" />
                {gcPreset.label} 大圏距離：約 {gcDistKm.toLocaleString()} km
              </div>
            )}

            {projection === 'azimuthal_eq' && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2">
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
                        : 'border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-100'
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
                      onClick={() => {
                        setAzCenter({ lon: p.lon, lat: p.lat, label: p.label });
                        if (typeof window !== 'undefined' && window.innerWidth < 768) {
                          setOptionsState({ open: false, forIso3: selectedIso3 });
                        }
                      }}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition ${
                        azCenter.label === p.label
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ホバーツールチップ */}
      {hoveredCountry && (
        <div
          className="pointer-events-none absolute z-20 hidden rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 shadow-md backdrop-blur-xs md:block"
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

      {/* 下部：図法解説ピル（クリックで詳細展開、スマホ国詳細表示時は自動非表示） */}
      <div
        className={`pointer-events-none absolute bottom-2 left-1/2 z-10 flex w-[calc(100%-24px)] max-w-xl -translate-x-1/2 justify-center ${
          mobileBottomOffsetVh > 0 ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="pointer-events-auto overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-md backdrop-blur-xs">
          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[11px] font-black text-slate-900 hover:bg-slate-50"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              <span className="truncate">{guide.name}</span>
            </span>
            {guideOpen ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
          </button>
          {guideOpen && (
            <div className="border-t border-slate-100 px-3 py-2">
              <span className="inline-block rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800">
                {guide.propertyBadge}
              </span>
              <p className="mt-1 text-[11px] leading-snug text-slate-600">{guide.description}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
