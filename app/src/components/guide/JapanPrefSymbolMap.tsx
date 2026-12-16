import { Circle, Grid2x2, Info, Loader2, Map as MapIcon, Search, Square } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

interface JapanPrefItem {
  code: string;
  nameJa: string;
  region: string;
  cx: number;
  cy: number;
  path: string;
}

interface JapanPrefIndicator {
  id: string;
  title: string;
  category: string;
  unit: string;
  year: string;
  source: string;
  recommendedMode: 'proportional_circle' | 'choropleth';
  examNote: string;
  values: Record<string, number>;
}

interface JapanPrefMapDataset {
  schemaVersion: string;
  viewBox: string;
  okinawaInsetBox: { x: number; y: number; w: number; h: number };
  prefectures: JapanPrefItem[];
  indicators: JapanPrefIndicator[];
}

type SymbolDisplayMode = 'circle' | 'square' | 'choropleth';

const CHORO_PALETTE = ['#f0fdf4', '#bbf7d0', '#4ade80', '#16a34a', '#14532d'];

function formatStatNumber(v: number): string {
  if (Number.isInteger(v)) return v.toLocaleString('ja-JP');
  if (Math.abs(v) >= 100) return Math.round(v).toLocaleString('ja-JP');
  return v.toLocaleString('ja-JP', { maximumFractionDigits: 2 });
}

/**
 * 全47都道府県フル数値・28統計項目による日本の統計図形表現図＆階級区分図マップ
 */
export function JapanPrefSymbolMap() {
  const [data, setData] = useState<JapanPrefMapDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCat, setSelectedCat] = useState<string>('すべて');
  const [searchKw, setSearchKw] = useState('');
  const [selectedIndId, setSelectedIndId] = useState<string>('jp_ag_output');
  const [displayMode, setDisplayMode] = useState<SymbolDisplayMode>('circle');
  const [activePrefCode, setActivePrefCode] = useState<string>('01');
  const [hoveredPrefCode, setHoveredPrefCode] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}data/japan_pref_map_v1.json`);
        if (!res.ok) throw new Error('都道府県統計地図データの読み込みに失敗しました');
        const json = (await res.json()) as JapanPrefMapDataset;
        if (!cancelled) setData(json);
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : '読込エラー');
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    if (!data) return ['すべて'];
    return ['すべて', ...Array.from(new Set(data.indicators.map((ind) => ind.category)))];
  }, [data]);

  const filteredIndicators = useMemo(() => {
    if (!data) return [];
    const kw = searchKw.trim().toLowerCase();
    return data.indicators.filter((ind) => {
      if (selectedCat !== 'すべて' && ind.category !== selectedCat) return false;
      if (!kw) return true;
      return `${ind.title} ${ind.category} ${ind.examNote}`.toLowerCase().includes(kw);
    });
  }, [data, selectedCat, searchKw]);

  const activeIndicator = useMemo(() => {
    if (!data) return null;
    return (
      filteredIndicators.find((i) => i.id === selectedIndId) ??
      data.indicators.find((i) => i.id === selectedIndId) ??
      filteredIndicators[0] ??
      data.indicators[0] ??
      null
    );
  }, [data, filteredIndicators, selectedIndId]);

  const handleSelectIndicator = (ind: JapanPrefIndicator) => {
    setSelectedIndId(ind.id);
    setDisplayMode(ind.recommendedMode === 'choropleth' ? 'choropleth' : 'circle');
  };

  const statsAnalysis = useMemo(() => {
    if (!data || !activeIndicator) return null;
    const rows = data.prefectures.map((pref) => ({
      pref,
      value: Number(activeIndicator.values[pref.code] ?? 0),
    }));
    const sorted = [...rows].sort((a, b) => b.value - a.value);
    const maxVal = Math.max(...rows.map((r) => r.value), 1e-6);
    const minVal = Math.min(...rows.map((r) => r.value));
    const sumVal = rows.reduce((acc, r) => acc + Math.max(0, r.value), 0);

    const rankByCode = new Map<string, number>();
    sorted.forEach((r, idx) => rankByCode.set(r.pref.code, idx + 1));

    // Quantile thresholds for choropleth (5 classes)
    const ascVals = [...rows].map((r) => r.value).sort((a, b) => a - b);
    const cuts = [0.2, 0.4, 0.6, 0.8].map(
      (q) => ascVals[Math.min(ascVals.length - 1, Math.floor(q * ascVals.length))],
    );
    const getChoroColor = (v: number): string => {
      if (v <= cuts[0]) return CHORO_PALETTE[0];
      if (v <= cuts[1]) return CHORO_PALETTE[1];
      if (v <= cuts[2]) return CHORO_PALETTE[2];
      if (v <= cuts[3]) return CHORO_PALETTE[3];
      return CHORO_PALETTE[4];
    };

    return { rows, sorted, maxVal, minVal, sumVal, rankByCode, cuts, getChoroColor };
  }, [data, activeIndicator]);

  if (loadError) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800">
        {loadError}
      </div>
    );
  }

  if (!data || !activeIndicator || !statsAnalysis) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
        47都道府県 統計図形表現図データを読み込み中...
      </div>
    );
  }

  const maxRadiusPx = 28;
  const targetPrefCode = hoveredPrefCode ?? activePrefCode;
  const targetPref = data.prefectures.find((p) => p.code === targetPrefCode) ?? data.prefectures[0];
  const targetVal = Number(activeIndicator.values[targetPref.code] ?? 0);
  const targetRank = statsAnalysis.rankByCode.get(targetPref.code) ?? 1;
  const targetShare =
    activeIndicator.recommendedMode === 'proportional_circle' && statsAnalysis.sumVal > 0
      ? (targetVal / statsAnalysis.sumVal) * 100
      : null;

  const refLevels = [1, 0.4, 0.1].map((frac) => ({
    val: statsAnalysis.maxVal * frac,
    r: maxRadiusPx * Math.sqrt(frac),
  }));

  const isCircleMismatch =
    displayMode === 'choropleth' && activeIndicator.recommendedMode === 'proportional_circle';
  const isChoroMismatch =
    displayMode !== 'choropleth' && activeIndicator.recommendedMode === 'choropleth';

  return (
    <section className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-2xs">
      {/* ヘッダー＆指標選択バー */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900 md:text-sm">
            <MapIcon className="h-4 w-4 text-emerald-600" />
            都道府県別 統計図形表現図・階級区分図マップ（全47都道府県×{data.indicators.length}項目）
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            絶対値（生産量・出荷額・発電量）は面積に比例する図形表現図、比率・密度は階級区分図で可視化
          </p>
        </div>

        {/* 表示モード切替 */}
        <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setDisplayMode('circle')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-extrabold transition ${
              displayMode === 'circle'
                ? 'bg-white text-emerald-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Circle className="h-3 w-3" /> 比例円
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('square')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-extrabold transition ${
              displayMode === 'square'
                ? 'bg-white text-emerald-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Square className="h-3 w-3" /> 比例正方形
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('choropleth')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-extrabold transition ${
              displayMode === 'choropleth'
                ? 'bg-white text-emerald-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Grid2x2 className="h-3 w-3" /> 階級区分図
          </button>
        </div>
      </div>

      {/* カテゴリ絞込・指標ピル */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(cat)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                  selectedCat === cat
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchKw}
              onChange={(e) => setSearchKw(e.target.value)}
              placeholder="統計テーマを検索..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1 pl-8 pr-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {filteredIndicators.map((ind) => {
            const isSel = ind.id === activeIndicator.id;
            return (
              <button
                key={ind.id}
                type="button"
                onClick={() => handleSelectIndicator(ind)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  isSel
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40'
                }`}
              >
                {ind.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* メイン2カラム：左=47都道府県SVG図形表現図 / 右=読図解説＆順位 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        {/* 左: 日本地図SVG */}
        <div className="relative flex flex-col justify-between rounded-xl border border-slate-200 bg-sky-50/40 p-2.5">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[11px]">
            <span className="font-extrabold text-slate-800">
              {activeIndicator.title}（{activeIndicator.unit}）
            </span>
            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 border border-slate-200">
              {activeIndicator.source}・{activeIndicator.year}
            </span>
          </div>

          {(isCircleMismatch || isChoroMismatch) && (
            <div className="mb-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10.5px] font-bold text-amber-900">
              {isCircleMismatch
                ? '共テ読図メモ：この項目は「絶対数」のため、本来は面積や県の大きさの影響を受けない「比例円・正方形」が適しています。'
                : '共テ読図メモ：この項目は「比率・密度」のため、面積比例記号ではなく「階級区分図」での表示が原則です。'}
            </div>
          )}

          <svg
            viewBox={data.viewBox}
            className="mx-auto h-auto w-full max-w-[540px] select-none"
            role="img"
            aria-label={`${activeIndicator.title} 都道府県地図`}
          >
            {/* 沖縄インセット枠 */}
            <rect
              x={data.okinawaInsetBox.x}
              y={data.okinawaInsetBox.y}
              width={data.okinawaInsetBox.w}
              height={data.okinawaInsetBox.h}
              rx={6}
              fill="#f8fafc"
              stroke="#94a3b8"
              strokeWidth={1.1}
              strokeDasharray="3 2"
            />
            <text
              x={data.okinawaInsetBox.x + 6}
              y={data.okinawaInsetBox.y + 13}
              fontSize={9.5}
              fontWeight={700}
              fill="#64748b"
            >
              沖縄県
            </text>

            {/* 47都道府県ポリゴン */}
            <g>
              {data.prefectures.map((pref) => {
                const v = Number(activeIndicator.values[pref.code] ?? 0);
                const isSelected = pref.code === activePrefCode;
                const isHovered = pref.code === hoveredPrefCode;
                const fill =
                  displayMode === 'choropleth'
                    ? statsAnalysis.getChoroColor(v)
                    : isSelected
                      ? '#fef3c7'
                      : isHovered
                        ? '#e0e7ff'
                        : '#ffffff';

                return (
                  <path
                    key={pref.code}
                    d={pref.path}
                    fill={fill}
                    stroke={isSelected ? '#d97706' : isHovered ? '#4f46e5' : '#64748b'}
                    strokeWidth={isSelected ? 1.8 : isHovered ? 1.4 : 0.7}
                    onMouseEnter={() => setHoveredPrefCode(pref.code)}
                    onMouseLeave={() => setHoveredPrefCode(null)}
                    onClick={() => setActivePrefCode(pref.code)}
                    className="cursor-pointer transition-colors"
                  />
                );
              })}
            </g>

            {/* 図形表現（比例円／比例正方形） */}
            {displayMode !== 'choropleth' && (
              <g pointerEvents="none">
                {[...data.prefectures]
                  .sort(
                    (a, b) =>
                      Number(activeIndicator.values[b.code] ?? 0) -
                      Number(activeIndicator.values[a.code] ?? 0),
                  )
                  .map((pref) => {
                    const v = Number(activeIndicator.values[pref.code] ?? 0);
                    if (v <= 0) return null;
                    const r = Math.max(2.2, maxRadiusPx * Math.sqrt(v / statsAnalysis.maxVal));
                    const isActive = pref.code === targetPref.code;
                    const fillColor = isActive ? 'rgba(225, 29, 72, 0.72)' : 'rgba(5, 150, 105, 0.56)';
                    const strokeColor = isActive ? '#9f1239' : '#065f46';

                    if (displayMode === 'square') {
                      const side = r * 1.75;
                      return (
                        <rect
                          key={`sym-${pref.code}`}
                          x={pref.cx - side / 2}
                          y={pref.cy - side / 2}
                          width={side}
                          height={side}
                          rx={1.5}
                          fill={fillColor}
                          stroke={strokeColor}
                          strokeWidth={isActive ? 1.6 : 0.9}
                        />
                      );
                    }
                    return (
                      <circle
                        key={`sym-${pref.code}`}
                        cx={pref.cx}
                        cy={pref.cy}
                        r={r}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={isActive ? 1.6 : 0.9}
                      />
                    );
                  })}
              </g>
            )}
          </svg>

          {/* 下部凡例 */}
          <div className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10.5px]">
            {displayMode !== 'choropleth' ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-600">
                  面積比例凡例（図形の面積 ∝ 数値）：
                </span>
                <div className="flex items-center gap-3">
                  {refLevels.map((lv, idx) => {
                    const sizePx = Math.max(8, Math.round(lv.r * 1.35));
                    return (
                      <span key={idx} className="inline-flex items-center gap-1 font-mono font-bold text-slate-700">
                        {displayMode === 'circle' ? (
                          <span
                            className="inline-block rounded-full border border-emerald-800 bg-emerald-500/55"
                            style={{ width: sizePx, height: sizePx }}
                          />
                        ) : (
                          <span
                            className="inline-block rounded-[2px] border border-emerald-800 bg-emerald-500/55"
                            style={{ width: sizePx, height: sizePx }}
                          />
                        )}
                        {formatStatNumber(Math.round(lv.val))}
                        {activeIndicator.unit}
                      </span>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-600">5階級区分（低→高）：</span>
                <div className="flex flex-wrap items-center gap-2">
                  {CHORO_PALETTE.map((col, idx) => {
                    const lo = idx === 0 ? statsAnalysis.minVal : statsAnalysis.cuts[idx - 1];
                    const hi = idx === 4 ? statsAnalysis.maxVal : statsAnalysis.cuts[idx];
                    return (
                      <span key={col} className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-700">
                        <span
                          className="inline-block h-3 w-3 rounded-[2px] border border-slate-400"
                          style={{ backgroundColor: col }}
                        />
                        {formatStatNumber(lo)}〜{formatStatNumber(hi)}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 右: 共テ読図ポイント＋都道府県別順位リスト */}
        <div className="flex flex-col gap-3">
          {/* 共テポイント */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-950">
            <div className="mb-1 flex items-center gap-1 font-extrabold text-amber-900">
              <Info className="h-3.5 w-3.5 text-amber-600" />
              読図ポイント・地理的背景
            </div>
            {activeIndicator.examNote}
          </div>

          {/* 選択／ホバー中の都道府県詳細 */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  全国 {targetRank}位 / 47
                </span>
                <span className="ml-2 text-sm font-black text-slate-900">
                  {targetPref.nameJa}
                </span>
                <span className="ml-1 text-[11px] text-slate-500">（{targetPref.region}）</span>
              </div>
              <div className="text-right font-mono text-sm font-black text-indigo-900">
                {formatStatNumber(targetVal)} {activeIndicator.unit}
                {targetShare != null && targetShare >= 0.1 && (
                  <span className="ml-1 text-[10.5px] font-bold text-indigo-700">
                    ({targetShare.toFixed(1)}%)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 上位12都道府県ランキング */}
          <div className="flex-1 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] font-extrabold text-slate-700">
              <span>上位都道府県ランキング（クリックで地図強調）</span>
              <span className="text-[10px] font-normal text-slate-400">全47件収録</span>
            </div>
            <div className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
              {statsAnalysis.sorted.slice(0, 15).map((row, idx) => {
                const pctBar = Math.max(
                  4,
                  Math.round((row.value / Math.max(1e-6, statsAnalysis.maxVal)) * 100),
                );
                const isSel = row.pref.code === targetPref.code;
                return (
                  <button
                    key={row.pref.code}
                    type="button"
                    onClick={() => setActivePrefCode(row.pref.code)}
                    className={`block w-full rounded-lg px-2 py-1 text-left transition ${
                      isSel ? 'bg-indigo-100/80 ring-1 ring-indigo-300' : 'hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9.5px] font-extrabold ${
                            idx === 0
                              ? 'bg-amber-400 text-amber-950'
                              : idx < 3
                                ? 'bg-slate-700 text-white'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-bold text-slate-900">{row.pref.nameJa}</span>
                      </div>
                      <span className="font-mono font-bold text-slate-700">
                        {formatStatNumber(row.value)} {activeIndicator.unit}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${pctBar}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
