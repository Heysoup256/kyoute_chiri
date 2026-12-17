import * as echarts from 'echarts';
import type { FeatureCollection, Geometry } from 'geojson';
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Factory,
  Fuel,
  History,
  LineChart,
  Map as MapIcon,
  MapPin,
  Route,
  Search,
  Sparkles,
  Users,
  Wheat,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CountryData,
  GeoCountryProperties,
  JapanDomesticStats,
  RankingCategory,
  RankingEntry,
  TimeSeriesSliderItem,
  WorldRankingItem,
  WorldRankingsDataset,
  WorldScatterChart,
} from '../../types/schema_v1';
import { GuideChartCard } from './GuideChartCard';
import { JapanDomesticStatsSection } from './JapanDomesticStatsSection';
import { TimeSliderSection } from './TimeSliderSection';
import { WorldFlowMapCard } from './WorldFlowMapCard';

interface WorldRankingsViewProps {
  dataset: WorldRankingsDataset | null;
  countriesGeoJson: FeatureCollection<Geometry, GeoCountryProperties>;
  countriesData?: Record<string, CountryData>;
  timeSliders?: TimeSeriesSliderItem[];
  japanDomesticStats?: JapanDomesticStats | null;
  focusedItemId?: string | null;
  onSelectCountry: (iso3: string) => void;
  onHighlightCountries: (label: string, iso3s: string[]) => void;
  onPracticeCategory?: (opts: { category: string; label: string }) => void;
}

type RankingsMainTab = 'rankings' | 'charts' | 'sliders' | 'flows' | 'japan_stats';
type CategoryFilter = 'all' | RankingCategory;

const MAIN_TABS: { id: RankingsMainTab; label: string; icon: typeof BarChart3 }[] = [
  { id: 'rankings', label: '品目ランキング', icon: BarChart3 },
  { id: 'charts', label: '比較グラフ＆散布図', icon: LineChart },
  { id: 'sliders', label: '時代変化スライダー', icon: History },
  { id: 'flows', label: '国際移動フロー地図', icon: Route },
  { id: 'japan_stats', label: '日本国内統計', icon: MapIcon },
];

const CATEGORY_CHIPS: { id: CategoryFilter; label: string; icon: typeof BarChart3 }[] = [
  { id: 'all', label: 'すべて', icon: BarChart3 },
  { id: 'agriculture', label: '農林水産', icon: Wheat },
  { id: 'resource', label: '資源・発電', icon: Fuel },
  { id: 'industry', label: '工業・貿易', icon: Factory },
  { id: 'society', label: '人口・生活・観光', icon: Users },
];

const CATEGORY_META: Record<
  RankingCategory,
  { label: string; badgeClass: string }
> = {
  agriculture: {
    label: '農林水産',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  resource: {
    label: '資源・発電',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  industry: {
    label: '工業・貿易',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  society: {
    label: '人口・生活・観光',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

const STACKED_SEGMENT_COLORS: { bg: string; text: string }[] = [
  { bg: '#2563eb', text: '#ffffff' },
  { bg: '#059669', text: '#ffffff' },
  { bg: '#d97706', text: '#ffffff' },
  { bg: '#dc2626', text: '#ffffff' },
  { bg: '#7c3aed', text: '#ffffff' },
  { bg: '#0891b2', text: '#ffffff' },
  { bg: '#db2777', text: '#ffffff' },
];

const SHORT_COUNTRY_NAME: Record<string, string> = {
  アメリカ合衆国: '米国',
  オーストラリア: '豪州',
  サウジアラビア: 'サウジ',
  アラブ首長国連邦: 'UAE',
  コンゴ民主共和国: 'コンゴ民',
  イギリス: '英国',
  ニュージーランド: 'NZ',
  南アフリカ共和国: '南ア',
  南アフリカ: '南ア',
  コートジボワール: 'コートジ',
  ブルキナファソ: 'ブルキナ',
  パプアニューギニア: 'PNG',
  カザフスタン: 'カザフ',
  ウズベキスタン: 'ウズベク',
  アゼルバイジャン: 'アゼルバイ',
  トルクメニスタン: 'トルクメ',
  アフガニスタン: 'アフガン',
  バングラデシュ: 'バングラ',
};

function shortCountryName(nameJa: string): string {
  return SHORT_COUNTRY_NAME[nameJa] ?? nameJa;
}

function formatStatVal(value: number): string {
  return Number.isInteger(value)
    ? value.toLocaleString()
    : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function ScatterPlotCard({
  chart,
  onSelectCountry,
  onHighlightAll,
}: {
  chart: WorldScatterChart;
  onSelectCountry: (iso3: string) => void;
  onHighlightAll: (label: string, iso3s: string[]) => void;
}) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const [selectedIso, setSelectedIso] = useState<string | null>(null);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const instance = echarts.init(el);

    const groups = new Map<string, typeof chart.points>();
    for (const pt of chart.points) {
      if (!groups.has(pt.group)) groups.set(pt.group, []);
      groups.get(pt.group)!.push(pt);
    }

    const xs = chart.points.map((p) => p.x);
    const ys = chart.points.map((p) => p.y);
    const minX = Math.min(0, Math.floor(Math.min(...xs) * 1.1));
    const maxX = Math.ceil(Math.max(...xs) * 1.14);
    const minY = Math.min(0, Math.floor(Math.min(...ys) * 1.1));
    const maxY = Math.ceil(Math.max(...ys) * 1.16);

    const option: echarts.EChartsOption = {
      animationDuration: 300,
      // 凡例と縦軸ラベル・横軸ラベルの重なりを防止するため十分な余白を確保
      grid: { left: 64, right: 24, top: 48, bottom: 52 },
      tooltip: {
        trigger: 'item',
        formatter: (params: unknown) => {
          const p = params as { data?: { raw?: (typeof chart.points)[number] } };
          const raw = p.data?.raw;
          if (!raw) return '';
          return `
            <div style="max-width:220px;white-space:normal;font-size:12px;">
              <b>${raw.nameJa}</b>（${raw.group}）<br/>
              値: (${raw.x}, ${raw.y})<br/>
              <span style="color:#475569">${raw.note ?? ''}</span>
            </div>
          `;
        },
      },
      legend: {
        top: 2,
        left: 'center',
        type: 'scroll',
        pageIconSize: 10,
        textStyle: { fontSize: 10.5, color: '#334155' },
        itemWidth: 10,
        itemHeight: 10,
      },
      xAxis: {
        type: 'value',
        name: chart.xLabel,
        nameLocation: 'middle',
        nameGap: 30,
        nameTextStyle: { fontSize: 10.5, fontWeight: 'bold', color: '#475569' },
        min: minX,
        max: maxX,
        axisLabel: { fontSize: 10, color: '#64748b' },
        splitLine: { lineStyle: { color: '#e2e8f0', type: 'dashed' } },
      },
      yAxis: {
        type: 'value',
        name: chart.yLabel,
        nameLocation: 'middle',
        nameRotate: 90,
        nameGap: 48,
        nameTextStyle: { fontSize: 10.5, fontWeight: 'bold', color: '#475569' },
        min: minY,
        max: maxY,
        axisLabel: { fontSize: 10, color: '#64748b' },
        splitLine: { lineStyle: { color: '#e2e8f0', type: 'dashed' } },
      },
      series: Array.from(groups.entries()).map(([grp, pts]) => ({
        name: grp,
        type: 'scatter' as const,
        symbolSize: 11,
        itemStyle: {
          color: pts[0]?.color ?? '#4f46e5',
          borderColor: '#ffffff',
          borderWidth: 1.5,
        },
        label: {
          show: true,
          position: 'top' as const,
          formatter: (par: unknown) => {
            const d = par as { data?: { raw?: { nameJa?: string } } };
            return d.data?.raw?.nameJa ?? '';
          },
          fontSize: 10,
          fontWeight: 'bold',
          color: '#1e293b',
        },
        labelLayout: {
          hideOverlap: true,
        },
        data: pts.map((pt) => ({
          value: [pt.x, pt.y],
          raw: pt,
        })),
      })),
    };

    instance.setOption(option);
    instance.on('click', (params: unknown) => {
      const p = params as { data?: { raw?: (typeof chart.points)[number] } };
      if (p.data?.raw?.iso3) {
        setSelectedIso(p.data.raw.iso3);
      }
    });

    const ro = new ResizeObserver(() => {
      instance.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      instance.dispose();
    };
  }, [chart]);

  const activePoint = chart.points.find((p) => p.iso3 === selectedIso);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 md:text-base">{chart.title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{chart.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() =>
            onHighlightAll(
              chart.title,
              chart.points.map((p) => p.iso3),
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-cyan-300 bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-800 hover:bg-cyan-100"
        >
          <MapPin className="h-3.5 w-3.5" />
          登場国を地図でハイライト
        </button>
      </div>

      <div ref={elRef} className="mt-3 h-[330px] w-full md:h-[370px]" />

      {activePoint && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs">
          <div>
            <span className="font-extrabold text-indigo-900">{activePoint.nameJa}</span>
            <span className="ml-2 text-slate-600">{activePoint.note}</span>
          </div>
          <button
            type="button"
            onClick={() => onSelectCountry(activePoint.iso3)}
            className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700"
          >
            この国の詳細を見る
          </button>
        </div>
      )}

      {/* 4象限解説 */}
      <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        {chart.quadrants.map((qText, idx) => (
          <div
            key={idx}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700"
          >
            {qText}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-950">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div>
          <span className="font-extrabold">共テ判別の鉄則：</span>
          {chart.examPoint}
        </div>
      </div>
    </section>
  );
}

function StackedRankingBar({
  label,
  entries,
  unit,
  onSelectCountry,
  onHighlightSeries,
}: {
  label: string;
  entries: RankingEntry[];
  unit: string;
  onSelectCountry: (iso3: string) => void;
  onHighlightSeries?: () => void;
}) {
  if (entries.length === 0) return null;

  const hasShare = entries.some((e) => e.sharePct != null);
  const shareSum = entries.reduce((acc, e) => acc + Math.max(0, e.sharePct ?? 0), 0);
  const isWorldShare = hasShare && shareSum > 0 && shareSum <= 100.5;
  const valSum = entries.reduce((acc, e) => acc + Math.max(0, e.value), 0);

  const segments = entries.map((ent, idx) => {
    const pct = isWorldShare
      ? shareSum > 100
        ? (Math.max(0, ent.sharePct ?? 0) / shareSum) * 100
        : Math.max(0, ent.sharePct ?? 0)
      : valSum > 0
        ? (Math.max(0, ent.value) / valSum) * 100
        : 100 / entries.length;
    const color = STACKED_SEGMENT_COLORS[idx % STACKED_SEGMENT_COLORS.length];
    const pctText =
      isWorldShare && ent.sharePct != null
        ? `${Number.isInteger(ent.sharePct) ? ent.sharePct : ent.sharePct.toFixed(1)}%`
        : formatStatVal(ent.value);
    return { ent, idx, pct, color, pctText };
  });

  const otherPct = isWorldShare ? Math.max(0, 100 - shareSum) : 0;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-extrabold text-slate-700">{label}</span>
          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-500">
            {isWorldShare ? '世界シェア100%' : `上位比 (${unit})`}
          </span>
        </div>
        {onHighlightSeries && (
          <button
            type="button"
            onClick={onHighlightSeries}
            className="inline-flex shrink-0 items-center gap-0.5 rounded border border-cyan-200 bg-cyan-50 px-1.5 py-0.5 text-[10px] font-bold text-cyan-800 hover:bg-cyan-100"
            title={`${label}の上位国を地図上でハイライト`}
          >
            <MapPin className="h-2.5 w-2.5" />
            地図
          </button>
        )}
      </div>

      {/* 横向き 100% 積み上げ帯グラフ */}
      <div className="flex h-7 w-full overflow-hidden rounded-md border border-slate-200 bg-slate-100">
        {segments.map(({ ent, idx, pct, color, pctText }) => {
          const tip = `${idx + 1}位 ${ent.nameJa}: ${formatStatVal(ent.value)} ${unit}${
            ent.sharePct != null ? ` (${ent.sharePct}%)` : ''
          }${ent.note ? ` — ${ent.note}` : ''}`;
          return (
            <button
              key={`${ent.iso3}-${ent.nameJa}-${idx}`}
              type="button"
              onClick={() => onSelectCountry(ent.iso3)}
              style={{ width: `${pct}%`, backgroundColor: color.bg, color: color.text }}
              title={tip}
              className="flex min-w-0 cursor-pointer items-center justify-center border-r border-white/40 px-0.5 text-[10px] font-extrabold leading-none transition last:border-r-0 hover:brightness-110"
            >
              {pct >= 13 ? (
                <span className="truncate">
                  {shortCountryName(ent.nameJa)} {pctText}
                </span>
              ) : pct >= 6.5 ? (
                <span className="truncate">{pctText}</span>
              ) : null}
            </button>
          );
        })}
        {otherPct >= 0.5 && (
          <div
            style={{ width: `${otherPct}%` }}
            title={`その他（約${otherPct.toFixed(1)}%）`}
            className="flex min-w-0 items-center justify-center bg-slate-200 px-0.5 text-[9.5px] font-bold text-slate-600"
          >
            {otherPct >= 11 ? <span className="truncate">他 {Math.round(otherPct)}%</span> : null}
          </div>
        )}
      </div>

      {/* 凡例チップ（タップで国詳細へジャンプ） */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] leading-tight">
        {segments.map(({ ent, idx, color }) => {
          const valLabel =
            isWorldShare && ent.sharePct != null
              ? `${ent.sharePct}%`
              : `${formatStatVal(ent.value)}${unit && !unit.includes('%') ? ` ${unit}` : unit === '%' ? '%' : ''}`;
          return (
            <button
              key={`leg-${ent.iso3}-${ent.nameJa}-${idx}`}
              type="button"
              onClick={() => onSelectCountry(ent.iso3)}
              title={`${formatStatVal(ent.value)} ${unit}${ent.note ? ` / ${ent.note}` : ''}`}
              className="inline-flex items-center gap-1 rounded px-0.5 py-0.5 text-slate-700 hover:bg-indigo-50 hover:text-indigo-800"
            >
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: color.bg }}
              />
              <span className="font-bold">
                {idx + 1}.{shortCountryName(ent.nameJa)}
              </span>
              <span className="font-mono text-[10px] text-slate-500">{valLabel}</span>
            </button>
          );
        })}
        {otherPct >= 0.5 && (
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
            <span className="inline-block h-2 w-2 rounded-full bg-slate-300" />
            他 {otherPct.toFixed(1)}%
          </span>
        )}
      </div>
    </div>
  );
}

function RankingCard({
  item,
  isFocused,
  onSelectCountry,
  onHighlightCountries,
  onPracticeCategory,
}: {
  item: WorldRankingItem;
  isFocused: boolean;
  onSelectCountry: (iso3: string) => void;
  onHighlightCountries: (label: string, iso3s: string[]) => void;
  onPracticeCategory?: (opts: { category: string; label: string }) => void;
}) {
  const [memoOpen, setMemoOpen] = useState(false);
  const meta = CATEGORY_META[item.category] ?? CATEGORY_META.industry;
  const hasSecondary = Boolean(item.secondaryTop && item.secondaryTop.length > 0);

  return (
    <article
      id={`ranking-${item.id}`}
      className={`flex flex-col justify-between rounded-xl border bg-white p-3 shadow-2xs transition ${
        isFocused ? 'border-cyan-500 ring-2 ring-cyan-200' : 'border-slate-200'
      }`}
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
              >
                {meta.label}
              </span>
              <span className="text-[10px] text-slate-400">
                {item.source}（{item.dataYear}）
              </span>
            </div>
            <h3 className="mt-1 text-sm font-extrabold leading-snug text-slate-900">
              {item.title}
            </h3>
          </div>

          {onPracticeCategory && (
            <button
              type="button"
              onClick={() =>
                onPracticeCategory({
                  category: item.category,
                  label: `${meta.label}（${item.title.split('（')[0]}）`,
                })
              }
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10.5px] font-bold text-indigo-800 hover:bg-indigo-100"
              title="この統計分野の演習問題へ進む"
            >
              <Sparkles className="h-3 w-3" />
              演習
            </button>
          )}
        </div>

        {/* 主要指標・比較指標を切り替えなしで同時に100%積み上げ横帯グラフ表示 */}
        <div className="space-y-2.5">
          <StackedRankingBar
            label={item.primaryLabel}
            entries={item.primaryTop}
            unit={item.unit}
            onSelectCountry={onSelectCountry}
            onHighlightSeries={() =>
              onHighlightCountries(
                `${item.title.split('（')[0]}：${item.primaryLabel}`,
                Array.from(new Set(item.primaryTop.map((e) => e.iso3))),
              )
            }
          />
          {hasSecondary && item.secondaryTop && (
            <div className="border-t border-slate-100 pt-2">
              <StackedRankingBar
                label={item.secondaryLabel ?? '比較指標'}
                entries={item.secondaryTop}
                unit={item.unit}
                onSelectCountry={onSelectCountry}
                onHighlightSeries={() =>
                  onHighlightCountries(
                    `${item.title.split('（')[0]}：${item.secondaryLabel ?? '比較指標'}`,
                    Array.from(new Set((item.secondaryTop ?? []).map((e) => e.iso3))),
                  )
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* 共テ引っ掛け・補足メモ（普段は1行コンパクト、タップで全注釈展開） */}
      <div className="mt-2.5 border-t border-slate-100 pt-2">
        <button
          type="button"
          onClick={() => setMemoOpen((v) => !v)}
          className="flex w-full items-start justify-between gap-2 rounded-lg bg-amber-50/75 px-2.5 py-1.5 text-left text-[11px] text-amber-950 hover:bg-amber-100/70"
        >
          <span className="flex min-w-0 items-start gap-1.5">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span className={memoOpen ? 'leading-relaxed' : 'line-clamp-1 leading-snug'}>
              <strong className="font-extrabold">共テ鉄則：</strong>
              {item.examTrap}
            </span>
          </span>
          {memoOpen ? (
            <ChevronUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
          ) : (
            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
          )}
        </button>
        {memoOpen && (
          <div className="mt-1.5 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[10.5px] text-slate-700">
            <div>
              <div className="font-bold text-slate-800">{item.primaryLabel}</div>
              <ul className="mt-0.5 space-y-0.5">
                {item.primaryTop.map((e, i) => (
                  <li key={`p-note-${e.iso3}-${i}`} className="leading-snug">
                    <button
                      type="button"
                      onClick={() => onSelectCountry(e.iso3)}
                      className="font-bold text-indigo-700 hover:underline"
                    >
                      {i + 1}.{e.nameJa}
                    </button>
                    ：{formatStatVal(e.value)} {item.unit}
                    {e.sharePct != null ? ` (${e.sharePct}%)` : ''}
                    {e.note ? ` — ${e.note}` : ''}
                  </li>
                ))}
              </ul>
            </div>
            {hasSecondary && item.secondaryTop && (
              <div className="border-t border-slate-200 pt-1.5">
                <div className="font-bold text-slate-800">{item.secondaryLabel ?? '比較指標'}</div>
                <ul className="mt-0.5 space-y-0.5">
                  {item.secondaryTop.map((e, i) => (
                    <li key={`s-note-${e.iso3}-${i}`} className="leading-snug">
                      <button
                        type="button"
                        onClick={() => onSelectCountry(e.iso3)}
                        className="font-bold text-indigo-700 hover:underline"
                      >
                        {i + 1}.{e.nameJa}
                      </button>
                      ：{formatStatVal(e.value)} {item.unit}
                      {e.sharePct != null ? ` (${e.sharePct}%)` : ''}
                      {e.note ? ` — ${e.note}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * 共通テスト統計データブック＆ランキングビュー
 * （52品目ランキング・主要国比較グラフ＆4象限散布図・太さ可変矢印の国際移動フロー地図・日本国内統計）
 */
export function WorldRankingsView({
  dataset,
  countriesGeoJson,
  countriesData,
  timeSliders,
  japanDomesticStats,
  focusedItemId,
  onSelectCountry,
  onHighlightCountries,
  onPracticeCategory,
}: WorldRankingsViewProps) {
  const [mainTab, setMainTab] = useState<RankingsMainTab>('rankings');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [filterText, setFilterText] = useState('');
  const [selectedFlowId, setSelectedFlowId] = useState<string>('');

  useEffect(() => {
    if (!focusedItemId) return;
    const t = window.setTimeout(() => {
      document
        .getElementById(`ranking-${focusedItemId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    return () => window.clearTimeout(t);
  }, [focusedItemId]);

  const filteredItems = useMemo(() => {
    if (!dataset) return [];
    const kw = filterText.trim().toLowerCase();
    return dataset.items.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) {
        return false;
      }
      if (!kw) return true;
      const hay = [
        item.title,
        item.examTrap,
        item.tags.join(' '),
        item.primaryTop.map((e) => e.nameJa).join(' '),
        (item.secondaryTop ?? []).map((e) => e.nameJa).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(kw);
    });
  }, [dataset, catFilter, filterText]);

  if (!dataset) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-slate-500">
        統計データブックを読み込み中...
      </div>
    );
  }

  const comparisonCharts = dataset.comparisonCharts ?? [];
  const flowMaps = dataset.flowMaps ?? [];
  const activeFlowMap =
    flowMaps.find((fm) => fm.id === selectedFlowId) ?? flowMaps[0] ?? null;

  return (
    <div className="flex h-full flex-col bg-slate-50">
      {/* サブナビ＆絞り込みバー */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-3 py-2.5 md:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {MAIN_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = mainTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMainTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-2xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {mainTab === 'rankings' && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="品目・国名で絞り込み（例: 小麦, 銅）"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* ランキング時のカテゴリ切替チップ */}
          {mainTab === 'rankings' && (
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {CATEGORY_CHIPS.map((chip) => {
                const Icon = chip.icon;
                const active = catFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setCatFilter(chip.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-bold transition ${
                      active
                        ? 'border-slate-800 bg-slate-800 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {chip.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* メインコンテンツ */}
      <div className="flex-1 overflow-y-auto p-3 md:p-6">
        <div className="mx-auto max-w-6xl space-y-6">
          {mainTab === 'rankings' && (
            <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-extrabold tracking-wide text-slate-500 uppercase">
                    100%積み上げ帯グラフ一覧（{filteredItems.length}品目）
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    帯・国名タップで詳細表示 / 全系列同時表示（切替不要）
                  </span>
                </div>

                {filteredItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                    一致する統計項目がありません。別のキーワードでお試しください。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {filteredItems.map((item) => (
                    <RankingCard
                      key={item.id}
                      item={item}
                      isFocused={focusedItemId === item.id}
                      onSelectCountry={onSelectCountry}
                      onHighlightCountries={onHighlightCountries}
                      onPracticeCategory={onPracticeCategory}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {mainTab === 'charts' && (
            <div className="space-y-6">
              {comparisonCharts.length > 0 && (
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-extrabold tracking-wide text-slate-500 uppercase">
                      主要国・世界地域 構成比＆時系列比較グラフ（{comparisonCharts.length}本）
                    </h2>
                    <span className="text-[11px] text-slate-500">
                      棒グラフ・折れ線にカーソル／タップで詳細値表示
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    {comparisonCharts.map((ch) => (
                      <GuideChartCard key={ch.id} spec={ch} />
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-extrabold tracking-wide text-slate-500 uppercase">
                    共テ必須・4象限散布図分析（{dataset.scatters.length}本）
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    点をクリックすると該当国の詳細が開きます
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {dataset.scatters.map((sc) => (
                    <ScatterPlotCard
                      key={sc.id}
                      chart={sc}
                      onSelectCountry={onSelectCountry}
                      onHighlightAll={onHighlightCountries}
                    />
                  ))}
                </div>
              </section>
            </div>
          )}

          {mainTab === 'sliders' && (
            <TimeSliderSection
              sliders={timeSliders ?? []}
              countriesData={countriesData}
              onSelectCountry={onSelectCountry}
            />
          )}

          {mainTab === 'flows' && (
            <div className="space-y-4">
              {flowMaps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                  国際移動フロー地図データを読み込み中です...
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {flowMaps.map((fm) => {
                      const active = activeFlowMap?.id === fm.id;
                      return (
                        <button
                          key={fm.id}
                          type="button"
                          onClick={() => setSelectedFlowId(fm.id)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-300'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {fm.title.split('（')[0]}
                        </button>
                      );
                    })}
                  </div>

                  {activeFlowMap && (
                    <WorldFlowMapCard
                      key={activeFlowMap.id}
                      flowMap={activeFlowMap}
                      countriesGeoJson={countriesGeoJson}
                      onSelectCountry={onSelectCountry}
                      onHighlightCountries={onHighlightCountries}
                    />
                  )}
                </>
              )}
            </div>
          )}

          {mainTab === 'japan_stats' && (
            <JapanDomesticStatsSection domesticStats={japanDomesticStats} />
          )}
        </div>
      </div>
    </div>
  );
}
