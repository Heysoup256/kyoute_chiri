import type { Geometry } from 'geojson';
import { Loader2, MapPin, Navigation, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { PlaceEntry } from '../../types/schema_v1';

interface UsStateDetail {
  code: string;
  nameEn: string;
  nameJa: string;
  capitalJa: string;
  region: string;
  populationMan: number;
  areaKm2: number;
  koppen: string;
  majorCities: string[];
  agriculture: string;
  industryAndResources: string;
  natureAndCulture: string;
  examPoint: string;
  svgX: number;
  svgY: number;
  lng: number;
  lat: number;
  bounds: [number, number, number, number];
  svgPath: string;
  geometry: Geometry;
}

interface UsStatesDataset {
  schemaVersion: string;
  viewBox: string;
  states: UsStateDetail[];
}

interface UsStatesExplorerProps {
  onFocusPlace: (place: PlaceEntry) => void;
}

const REGION_COLOR_MAP: Record<string, { fill: string; active: string; badge: string }> = {
  北東部: { fill: '#c7d2fe', active: '#4f46e5', badge: 'bg-indigo-100 text-indigo-800' },
  中西部: { fill: '#fde68a', active: '#d97706', badge: 'bg-amber-100 text-amber-800' },
  南部: { fill: '#fbcfe8', active: '#db2777', badge: 'bg-pink-100 text-pink-800' },
  西部: { fill: '#bae6fd', active: '#0284c7', badge: 'bg-sky-100 text-sky-800' },
  非本土: { fill: '#a7f3d0', active: '#059669', badge: 'bg-emerald-100 text-emerald-800' },
};

const REGIONS = ['すべて', '北東部', '中西部', '南部', '西部', '非本土'] as const;

/**
 * アメリカ合衆国 全50州＋ワシントンD.C.（51地域）の州別地図＆地理詳細ビュー
 */
export function UsStatesExplorer({ onFocusPlace }: UsStatesExplorerProps) {
  const [dataset, setDataset] = useState<UsStatesDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>('CA');
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<string>('すべて');
  const [searchKw, setSearchKw] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}data/us_states_v1.json`);
        if (!res.ok) throw new Error('米国50州データの読み込みに失敗しました');
        const json = (await res.json()) as UsStatesDataset;
        if (!cancelled) setDataset(json);
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : '読込エラー');
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredStates = useMemo(() => {
    if (!dataset) return [];
    const kw = searchKw.trim().toLowerCase();
    return dataset.states.filter((st) => {
      if (regionFilter !== 'すべて' && st.region !== regionFilter) return false;
      if (!kw) return true;
      const hay = `${st.code} ${st.nameJa} ${st.nameEn} ${st.capitalJa} ${st.majorCities.join(' ')} ${st.agriculture} ${st.industryAndResources} ${st.natureAndCulture} ${st.examPoint}`.toLowerCase();
      return hay.includes(kw);
    });
  }, [dataset, regionFilter, searchKw]);

  const filteredCodeSet = useMemo(
    () => new Set(filteredStates.map((s) => s.code)),
    [filteredStates],
  );

  if (loadError) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800">
        {loadError}
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
        アメリカ50州＋DCの詳細データを読み込み中...
      </div>
    );
  }

  const activeState =
    dataset.states.find((s) => s.code === selectedCode) ??
    filteredStates[0] ??
    dataset.states[0];
  const hoveredState = hoveredCode
    ? dataset.states.find((s) => s.code === hoveredCode) ?? null
    : null;
  const activeStyle = REGION_COLOR_MAP[activeState.region] ?? REGION_COLOR_MAP['西部'];

  const handleFocusOnWorldMap = (st: UsStateDetail) => {
    onFocusPlace({
      id: `us-state-${st.code}`,
      name: `${st.nameJa}（${st.code}）`,
      aliases: [st.nameEn],
      category: `米国${st.region}・州詳細`,
      summary: `${st.examPoint}\n農業：${st.agriculture}\n工業：${st.industryAndResources}`,
      lng: st.lng,
      lat: st.lat,
      zoom: st.code === 'AK' ? 3.8 : st.areaKm2 < 25000 ? 6.4 : 5.2,
      bounds: st.bounds,
      iso3: 'USA',
      geometry: st.geometry,
    });
  };

  return (
    <div className="space-y-3">
      {/* 地域フィルタ＆キーワード検索 */}
      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {REGIONS.map((rg) => (
              <button
                key={rg}
                type="button"
                onClick={() => setRegionFilter(rg)}
                className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold transition ${
                  regionFilter === rg
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {rg}
              </button>
            ))}
          </div>
          <span className="text-[10.5px] font-bold text-slate-500">
            表示 {filteredStates.length} / 51地域
          </span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchKw}
            onChange={(e) => setSearchKw(e.target.value)}
            placeholder="州名・特産・キーワード（例: シェール / 半導体 / 小麦 / 綿花）"
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {/* インタラクティブ米国50州SVGマップ */}
      <div className="relative rounded-xl border border-slate-200 bg-sky-50/40 p-2">
        {hoveredState && (
          <div className="pointer-events-none absolute left-3 top-2 z-10 rounded-md border border-slate-200 bg-white/95 px-2 py-0.5 text-[11px] font-extrabold text-slate-900 shadow-xs">
            {hoveredState.nameJa} ({hoveredState.code}) ・ {hoveredState.region}
          </div>
        )}
        <svg
          viewBox={dataset.viewBox}
          className="h-auto w-full select-none"
          role="img"
          aria-label="アメリカ50州地図"
        >
          {/* アラスカ・ハワイ インセット枠 */}
          <rect
            x={12}
            y={302}
            width={148}
            height={130}
            rx={6}
            fill="#f8fafc"
            stroke="#94a3b8"
            strokeWidth={1}
            strokeDasharray="3 2"
          />
          <rect
            x={166}
            y={352}
            width={88}
            height={80}
            rx={6}
            fill="#f8fafc"
            stroke="#94a3b8"
            strokeWidth={1}
            strokeDasharray="3 2"
          />
          {dataset.states.map((st) => {
            const matches = filteredCodeSet.has(st.code);
            const isSel = st.code === activeState.code;
            const isHov = st.code === hoveredCode;
            const style = REGION_COLOR_MAP[st.region] ?? REGION_COLOR_MAP['西部'];
            const fill = !matches
              ? '#e2e8f0'
              : isSel
                ? style.active
                : isHov
                  ? '#818cf8'
                  : style.fill;
            return (
              <path
                key={st.code}
                d={st.svgPath}
                fill={fill}
                fillOpacity={matches ? 1 : 0.45}
                stroke={isSel ? '#0f172a' : '#475569'}
                strokeWidth={isSel ? 1.8 : 0.75}
                onMouseEnter={() => setHoveredCode(st.code)}
                onMouseLeave={() => setHoveredCode(null)}
                onClick={() => setSelectedCode(st.code)}
                className="cursor-pointer transition-colors"
              />
            );
          })}
          {/* 中・大型州の略称コード表示 */}
          <g pointerEvents="none">
            {dataset.states
              .filter((st) => st.areaKm2 >= 80000 || st.code === 'NY' || st.code === 'PA' || st.code === 'VA' || st.code === 'FL')
              .map((st) => {
                const isSel = st.code === activeState.code;
                return (
                  <text
                    key={`lbl-${st.code}`}
                    x={st.svgX}
                    y={st.svgY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={8.5}
                    fontWeight={800}
                    fill={isSel ? '#ffffff' : '#1e293b'}
                  >
                    {st.code}
                  </text>
                );
              })}
          </g>
        </svg>
      </div>

      {/* 一致州のクイックボタン一覧（東海岸小州・DCも選択しやすい） */}
      <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
        {filteredStates.map((st) => {
          const isSel = st.code === activeState.code;
          return (
            <button
              key={st.code}
              type="button"
              onClick={() => setSelectedCode(st.code)}
              className={`rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold transition ${
                isSel
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {st.nameJa.replace(/州$/, '')}
            </button>
          );
        })}
      </div>

      {/* 選択中の州 詳細カード */}
      <div className="rounded-xl border border-indigo-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${activeStyle.badge}`}>
                {activeState.region}
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                {activeState.code}
              </span>
              <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                気候: {activeState.koppen}
              </span>
            </div>
            <h4 className="mt-1 text-base font-black text-slate-900">
              {activeState.nameJa}
              <span className="ml-1.5 text-xs font-semibold text-slate-500">
                ({activeState.nameEn})
              </span>
            </h4>
          </div>
          <button
            type="button"
            onClick={() => handleFocusOnWorldMap(activeState)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-extrabold text-indigo-800 hover:bg-indigo-100"
          >
            <Navigation className="h-3.5 w-3.5" />
            地図で注目
          </button>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
            <div className="text-[10px] text-slate-500">州都</div>
            <div className="truncate font-extrabold text-slate-900">{activeState.capitalJa}</div>
          </div>
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
            <div className="text-[10px] text-slate-500">州人口目安</div>
            <div className="font-extrabold text-slate-900">
              約{activeState.populationMan.toLocaleString()}万人
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
            <div className="text-[10px] text-slate-500">面積</div>
            <div className="font-extrabold text-slate-900">
              {activeState.areaKm2.toLocaleString()} km²
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1 text-[11px]">
          <span className="inline-flex items-center gap-1 font-bold text-slate-600">
            <MapPin className="h-3 w-3 text-indigo-500" />
            主要都市:
          </span>
          {activeState.majorCities.map((ct) => (
            <span
              key={ct}
              className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-semibold text-slate-800"
            >
              {ct}
            </span>
          ))}
        </div>

        <div className="mt-2.5 space-y-1.5 text-[11.5px] leading-relaxed text-slate-700">
          <div>
            <strong className="text-slate-900">農業・林水産：</strong>
            {activeState.agriculture}
          </div>
          <div>
            <strong className="text-slate-900">工業・資源・サービス：</strong>
            {activeState.industryAndResources}
          </div>
          <div>
            <strong className="text-slate-900">自然・歴史・社会：</strong>
            {activeState.natureAndCulture}
          </div>
        </div>

        <div className="mt-2.5 rounded-lg border border-slate-200 border-l-2 border-l-amber-500 bg-amber-50/50 px-2.5 py-2 text-[11px] leading-snug text-slate-800">
          <strong className="text-amber-900">共テ読図・地理ポイント：</strong>
          {activeState.examPoint}
        </div>
      </div>
    </div>
  );
}
