import type { FeatureCollection, Geometry } from 'geojson';
import type {
  ClimateCity,
  CountryData,
  GeoLayerProperties,
  JapanGeographyDataset,
  SubnationalProfile,
  WorldRankingsDataset,
} from '../../types/schema_v1';
import type { GeneratedDrillQuestion } from './drillTypes';
import {
  CLIMATE_COHORT_SPECS,
  COUNTRY_ARCHETYPE_MAP,
  EXAM_STANDARD_ISO3_SET,
  type StatMatrixSpec,
} from './statMatrices';
import {
  CHOROPLETH_MAP_INDICATORS,
  CHOROPLETH_SHARED_LEGEND,
  JAPAN_PREF_STAT_MATRICES,
  SUBNATIONAL_STAT_MATRICES,
  UNSEEN_DEDUCTION_MATRICES,
  buildQuartileFillMap,
  extractJapanDomesticMatrices,
} from './unseenDeductionData';

const ZONE_COLORS = ['#2563eb', '#059669', '#d97706', '#e11d48'];
const POINT_COLORS = ['#2563eb', '#e11d48', '#059669', '#d97706'];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sortJa(items: string[]): string[] {
  return [...items].sort((a, b) => a.localeCompare(b, 'ja'));
}

function cleanCountryName(name: string): string {
  return name.split('（')[0].trim();
}

function fmtNum(v: number): string {
  if (Math.abs(v) >= 100) return Math.round(v).toLocaleString('ja-JP');
  if (Number.isInteger(v)) return v.toString();
  return Number(v.toFixed(1)).toString();
}

function make6Permutations(
  codes: [string, string, string],
  targets: [string, string, string],
): { choices: string[]; correctIndex: number } {
  const perms: [number, number, number][] = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  const entries = perms.map((p, idx) => ({
    text: `${codes[0]}：${targets[p[0]]} ／ ${codes[1]}：${targets[p[1]]} ／ ${codes[2]}：${targets[p[2]]}`,
    isCorrect: idx === 0,
  }));
  const mixed = shuffle(entries);
  return {
    choices: mixed.map((e) => e.text),
    correctIndex: mixed.findIndex((e) => e.isCorrect),
  };
}

/**
 * マトリックス内の数値が識別可能か（極端に酷似・全ゼロ列でないか）を確認する
 */
function hasHealthyVariance(rows: { values: number[] }[]): boolean {
  if (rows.length < 3) return false;
  const nCols = rows[0]?.values.length ?? 0;
  if (nCols === 0) return false;

  for (let c = 0; c < nCols; c++) {
    const colVals = rows.map((r) => r.values[c]);
    const span = Math.max(...colVals) - Math.min(...colVals);
    if (span <= 0) return false;
    const positive = colVals.filter((v) => v > 0).length;
    const negative = colVals.filter((v) => v < 0).length;
    if (positive + negative < Math.ceil(rows.length * 0.6)) return false;
  }

  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      let maxDiff = 0;
      for (let c = 0; c < nCols; c++) {
        const colVals = rows.map((r) => r.values[c]);
        const colSpan = Math.max(1, Math.max(...colVals) - Math.min(...colVals));
        maxDiff = Math.max(maxDiff, Math.abs(rows[i].values[c] - rows[j].values[c]) / colSpan);
      }
      if (maxDiff < 0.16) return false;
    }
  }
  return true;
}

/**
 * 2×2 / 3×3 両ブラインド表で、行と列を一意に識別できるか検証する
 */
function isBlindMatrixUnique(matrix: number[][]): boolean {
  const R = matrix.length;
  const C = matrix[0]?.length ?? 0;
  if (R < 2 || C < 2) return false;

  const colAllZero = Array.from({ length: C }, (_, c) =>
    matrix.every((row) => Math.abs(row[c]) < 1e-6),
  );
  if (colAllZero.some(Boolean)) return false;

  const rowSigs = matrix.map((r) => r.map((v) => Math.round(v)).join(','));
  if (new Set(rowSigs).size < R) return false;

  const colSigs = Array.from({ length: C }, (_, c) =>
    matrix.map((r) => Math.round(r[c])).join(','),
  );
  if (new Set(colSigs).size < C) return false;

  // 行と列を同時に入れ替えても同じになる対称行列を排除
  const rowSums = matrix.map((r) => r.reduce((a, b) => a + b, 0));
  if (Math.max(...rowSums) === 0) return false;
  for (let i = 0; i < R; i++) {
    for (let j = i + 1; j < R; j++) {
      const diff = matrix[i].reduce((acc, v, c) => acc + Math.abs(v - matrix[j][c]), 0);
      if (diff < 12) return false;
    }
  }
  for (let c1 = 0; c1 < C; c1++) {
    for (let c2 = c1 + 1; c2 < C; c2++) {
      const diff = matrix.reduce((acc, r) => acc + Math.abs(r[c1] - r[c2]), 0);
      if (diff < 12) return false;
    }
  }
  return true;
}

/**
 * 共通テスト式の「3段階消去法」思考プロセスを生成する
 */
export function buildStepByStepExplanation(q: GeneratedDrillQuestion): string[] {
  if (q.steps && q.steps.length >= 2) return q.steps;
  const steps: string[] = [];

  if (q.genre === 'unseen_infer') {
    steps.push('Step 1（未見指標の仕組みを仮定）：列見出し・単位から、どの自然条件や経済条件が値を押し上げるかを仮説立てする。');
    steps.push('Step 2（極端な数値からの切り分け）：最大値・最小値を示す行/列に、最も極端な背景を持つ国・指標を割り当てる。');
    steps.push('Step 3（残余の対比）：残る組合せを気候帯・宗教・流通・技術発達段階の違いで確定する。');
  } else if (q.genre === 'map_regional') {
    steps.push('Step 1（極値分布の把握）：濃色（高位）と薄色（低位）が、先進国・途上国・乾燥帯・高地・島嶼部のどこに集中しているかを確認する。');
    steps.push('Step 2（決定的対照地域の比較）：ラテンアメリカ・東アジア・アフリカ内陸など、指標ごとに色分けが逆転する地域で切り分ける。');
    steps.push('Step 3（残る地域の照合）：地域ごとの自然条件と経済・人口数値の整合性から最終確定する。');
  } else if (q.genre === 'stat_table') {
    steps.push('Step 1（基準項目の確定）：数値の差や特産地域性が最も明確な列（または行）から1〜2個を先に確定させる。');
    steps.push('Step 2（規模と割合の区別）：生産量・輸出量、あるいは総数と1人当たり／構成比の違いに注意して紛らわしい国・項目を分ける。');
    steps.push('Step 3（消去法）：確定した組合せと矛盾しない選択肢だけを残して最終決定する。');
  } else if (q.genre === 'climate_coords') {
    steps.push('Step 1（緯度と南北半球）：最暖月が7月なら北半球・1月なら南半球、年較差の大小で低緯度・海洋性と高緯度・内陸を分ける。');
    steps.push('Step 2（降水季節性）：夏少雨（Cs）・冬少雨（Aw/Cw）・年中多雨・年中乾燥のいずれかを地図上の位置と対応させる。');
    steps.push('Step 3（海流・標高の補正）：低緯度なのに冷涼なら高地、中緯度西岸で年較差が極小なら暖流と偏西風の影響を加味する。');
  } else if (q.genre === 'visual_infer') {
    steps.push('Step 1（構造の特徴抽出）：人口ピラミッドでは年少人口底辺と労働年齢・高齢層の幅を、景観写真では植生・建材・屋根・耕地形状を見る。');
    steps.push('Step 2（背景の因果特定）：少子高齢化・労働移民流入・モンスーン多雨・乾燥帯など形成要因を言語化する。');
    steps.push('Step 3（地域・国の確定）：特徴と完全に一致する国・地域だけを残す。');
  } else if (q.genre === 'graph_analysis') {
    steps.push('Step 1（軸・スケール・傾き確認）：縦横軸の指標、y=x基準線の上下、または部分構成比の絶対値と直近順位を把握する。');
    steps.push('Step 2（外れ点・急変系列）：最も右上の点、突出する割合、または逆転・急増した系列を先に特定する。');
    steps.push('Step 3（残りの相対位置）：残る項目・国の相対的な大小や推移差で確定する。');
  }

  return steps;
}

// ============================================================================
// A. 初見統計データ推論（正誤文なし・一部列隠し/両ブラインド/項目名当て）
// ============================================================================

export function makeUnseenInferQuestion(
  nonce: number,
  focusIso3?: string,
): GeneratedDrillQuestion | null {
  const pool = shuffle(UNSEEN_DEDUCTION_MATRICES);
  const prioritized = focusIso3
    ? [
        ...pool.filter((m) => m.rows.some((r) => r.iso3 === focusIso3)),
        ...pool.filter((m) => !m.rows.some((r) => r.iso3 === focusIso3)),
      ]
    : pool;

  for (const spec of prioritized) {
    const roll = Math.random();

    // 形式1（約40%）：3カ国（ア〜ウ）判別6択（約半数は3列からあえて1列を隠した2列版で難易度アップ）
    if (roll < 0.4) {
      const candidates =
        focusIso3 && spec.rows.some((r) => r.iso3 === focusIso3)
          ? [
              spec.rows.find((r) => r.iso3 === focusIso3)!,
              ...shuffle(spec.rows.filter((r) => r.iso3 !== focusIso3)),
            ].slice(0, 3)
          : shuffle(spec.rows).slice(0, 3);

      const ordered = shuffle(candidates);
      const useSubsetCols = Math.random() < 0.5 && spec.colLabels.length >= 3;
      const colIndices = useSubsetCols
        ? shuffle([0, 1, 2]).slice(0, 2).sort((a, b) => a - b)
        : spec.colLabels.map((_, i) => i);

      const projectedRows = ordered.map((r) => ({
        ...r,
        values: colIndices.map((ci) => r.values[ci]),
      }));
      if (!hasHealthyVariance(projectedRows)) continue;

      const codes: [string, string, string] = ['ア', 'イ', 'ウ'];
      const names = ordered.map((r) => cleanCountryName(r.countryName)) as [string, string, string];
      const { choices, correctIndex } = make6Permutations(codes, names);
      const shownCols = colIndices.map((ci) => spec.colLabels[ci]);

      const steps = [
        `Step 1（着眼点）：指標の性質（${spec.inferenceAxis}）から、極端な値をとる国を先に見つける。`,
        ...ordered.map(
          (r, i) =>
            `Step ${i + 2}（${codes[i]}＝${cleanCountryName(r.countryName)}）：${spec.cueByIso3[r.iso3 ?? ''] ?? spec.examPoint}`,
        ),
      ];

      return {
        id: `drill_unseen_${nonce}`,
        genre: 'unseen_infer',
        genreLabel: '初見統計推論',
        domainTag: '初見統計推論',
        signature: `unseen6:${spec.id}:${colIndices.join('')}:${ordered.map((r) => r.iso3).sort().join(',')}`,
        promptTitle: `【初見データ推論】${spec.title}`,
        promptBody: `${spec.leadContext}表中の ア〜ウ は ${sortJa(names).join('、')} のいずれかである。国名と記号との正しい組合せを一つ選びなさい。`,
        table: {
          caption: `${spec.title}（${useSubsetCols ? '抜粋2指標・' : ''}単位：${spec.unit}）`,
          headers: ['記号', ...shownCols.map((c) => `${c}(${spec.unit})`)],
          rows: projectedRows.map((r, i) => [codes[i], ...r.values.map((v) => fmtNum(v))]),
        },
        choices,
        correctIndex,
        explanation: spec.examPoint,
        steps,
        detailNotes: ordered.map(
          (r, i) => `${codes[i]}：${r.countryName} — ${spec.cueByIso3[r.iso3 ?? ''] ?? ''}`,
        ),
        relatedIso3s: ordered.map((r) => r.iso3).filter((x): x is string => Boolean(x)),
      };
    }

    // 形式2（約35%）：国名×項目 両方ブラインド（P・Q・R × カ・キ・ク）
    if (roll < 0.75) {
      const candRows = shuffle(spec.rows).slice(0, 3);
      const subM = candRows.map((r) => r.values);
      if (!isBlindMatrixUnique(subM)) continue;

      const rowCodes = ['P', 'Q', 'R'];
      const colCodes = ['カ', 'キ', 'ク'];
      const colOrder = shuffle([0, 1, 2]);
      const targetR = Math.floor(Math.random() * 3);
      const targetC = Math.floor(Math.random() * 3);
      const targetCountry = cleanCountryName(candRows[targetR].countryName);
      const targetCol = spec.colLabels[colOrder[targetC]];

      const countryStr = sortJa(candRows.map((r) => cleanCountryName(r.countryName))).join('、');
      const colStr = sortJa(colOrder.map((ci) => spec.colLabels[ci])).join('、');

      // 正解＋紛らわしい行/列誤りを含む6択（全9マスのうちターゲット含む6組合せ）
      const allCombos: { text: string; isAns: boolean }[] = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          allCombos.push({
            text: `${rowCodes[r]} — ${colCodes[c]}`,
            isAns: r === targetR && c === targetC,
          });
        }
      }
      const distractors = shuffle(allCombos.filter((x) => !x.isAns)).slice(0, 3);
      const choicesObjs = shuffle([allCombos.find((x) => x.isAns)!, ...distractors]);

      return {
        id: `drill_unseen_${nonce}`,
        genre: 'unseen_infer',
        genreLabel: '初見統計・両ブラインド',
        domainTag: '初見統計推論',
        signature: `unseen_db:${spec.id}:${candRows.map((r) => r.iso3).sort().join(',')}`,
        promptTitle: `【初見×両ブラインド】${spec.title}`,
        promptBody: `${spec.leadContext}表中の P〜R は ${countryStr} のいずれか、カ〜ク は ${colStr} のいずれか（単位：${spec.unit}）を示している。「${targetCountry}」と「${targetCol}」の組合せとして正しいものを一つ選びなさい。`,
        table: {
          caption: `${spec.title}（国・項目ともに記号表示、単位：${spec.unit}）`,
          headers: ['国 \\ 項目', ...colCodes],
          rows: candRows.map((r, ri) => [
            rowCodes[ri],
            ...colOrder.map((ci) => fmtNum(r.values[ci])),
          ]),
        },
        choices: choicesObjs.map((x) => x.text),
        correctIndex: choicesObjs.findIndex((x) => x.isAns),
        explanation: `正解は ${rowCodes[targetR]}（${targetCountry}）— ${colCodes[targetC]}（${targetCol}）。${spec.examPoint}`,
        steps: [
          `Step 1（項目軸 カ〜ク の見抜き方）：合計や国間の大小パターンから、各列が「${spec.colLabels.join('／')}」のどれに当たるか推定する。`,
          `Step 2（国軸 P〜R の特定）：${spec.cueByIso3[candRows[targetR].iso3 ?? ''] ?? spec.examPoint}`,
          `Step 3（交点の選択）：確定した ${rowCodes[targetR]} と ${colCodes[targetC]} の組合せを選ぶ。`,
        ],
        detailNotes: [
          `【国（行）】${candRows.map((r, ri) => `${rowCodes[ri]}＝${cleanCountryName(r.countryName)}`).join(' ／ ')}`,
          `【項目（列）】${colOrder.map((ci, cpos) => `${colCodes[cpos]}＝${spec.colLabels[ci]}`).join(' ／ ')}`,
        ],
        relatedIso3s: candRows.map((r) => r.iso3).filter((x): x is string => Boolean(x)),
      };
    }

    // 形式3（約25%）：項目名当て（国名を開示し、表の列 カ〜ク を6択で当てる）
    const rowsForItem = shuffle(spec.rows).slice(0, 4);
    if (!hasHealthyVariance(rowsForItem)) continue;

    const colOrder = shuffle([0, 1, 2]);
    const colCodes: [string, string, string] = ['カ', 'キ', 'ク'];
    const colNames = colOrder.map((ci) => spec.colLabels[ci]) as [string, string, string];
    const { choices, correctIndex } = make6Permutations(colCodes, colNames);

    return {
      id: `drill_unseen_${nonce}`,
      genre: 'unseen_infer',
      genreLabel: '初見統計・項目判別',
      domainTag: '初見統計推論',
      signature: `unseen_item:${spec.id}:${rowsForItem.map((r) => r.iso3).sort().join(',')}`,
      promptTitle: `【初見データ×項目特定】${spec.title}`,
      promptBody: `${spec.leadContext}表中の カ〜ク は、${sortJa(colNames).join('、')} のいずれか（単位：${spec.unit}）である。項目名と カ〜ク との正しい組合せを一つ選びなさい。`,
      table: {
        caption: `${spec.title}（単位：${spec.unit}）`,
        headers: ['国名', ...colCodes],
        rows: rowsForItem.map((r) => [
          cleanCountryName(r.countryName),
          ...colOrder.map((ci) => fmtNum(r.values[ci])),
        ]),
      },
      choices,
      correctIndex,
      explanation: spec.examPoint,
      detailNotes: colOrder.map(
        (ci, idx) =>
          `${colCodes[idx]}＝${spec.colLabels[ci]}（${rowsForItem.map((r) => `${cleanCountryName(r.countryName)}:${fmtNum(r.values[ci])}`).join('・')}）`,
      ),
      relatedIso3s: rowsForItem.map((r) => r.iso3).filter((x): x is string => Boolean(x)),
    };
  }

  return null;
}

// ============================================================================
// B. 地図統計・階級区分図（単色濃淡・低位〜高位・3枚比較／単図）
// ============================================================================

export function makeMapChoroplethQuestion(
  countriesData: Record<string, CountryData>,
  nonce: number,
  focusIso3?: string,
): GeneratedDrillQuestion | null {
  const allCountries = Object.values(countriesData).filter((c) => !c.isBasicEntry);

  // 75%: 共通テスト定番「3枚の階級区分図（図 ア〜ウ、すべて低位〜高位・単位なし）を見て指標を当て分ける6択」
  if (Math.random() < 0.75 && CHOROPLETH_MAP_INDICATORS.length >= 3) {
    // 同じ超類似グループ（1人GDP・3次産業・都市率）ばかり3つ選ばないよう調整
    const simGroupA = new Set([
      'choro_gdp_per_capita',
      'choro_tertiary_sector',
      'choro_urban_rate',
    ]);
    let picked3 = shuffle(CHOROPLETH_MAP_INDICATORS).slice(0, 3);
    for (let attempt = 0; attempt < 15; attempt++) {
      const cand = shuffle(CHOROPLETH_MAP_INDICATORS).slice(0, 3);
      const countA = cand.filter((x) => simGroupA.has(x.id)).length;
      if (countA <= 2) {
        picked3 = cand;
        break;
      }
    }

    const codes: [string, string, string] = ['ア', 'イ', 'ウ'];
    const labels = picked3.map((p) => p.label) as [string, string, string];
    const { choices, correctIndex } = make6Permutations(codes, labels);

    const mapSpecs = picked3.map((spec, idx) => ({
      mode: 'choropleth' as const,
      title: `図 ${codes[idx]}`,
      centerMode: 'pacific' as const,
      fillByIso3: buildQuartileFillMap(allCountries, spec),
      highlightIso3s: focusIso3 ? [focusIso3] : undefined,
      showEquatorAndTropics: false,
    }));

    return {
      id: `drill_choro3_${nonce}`,
      genre: 'map_regional',
      genreLabel: '世界地図・階級区分図比較',
      domainTag: '地図統計読取',
      signature: `choro3:${picked3.map((p) => p.id).sort().join(',')}`,
      promptTitle: '3枚の階級区分図（低位〜高位）の統計指標判別',
      promptBody: `図 ア〜図 ウ は、いずれも国別の統計指標を4段階（低位〜高位）で示した階級区分図である。これらは ${sortJa(labels).join('、')} のいずれかである。指標名と 図 ア〜ウ との正しい組合せを一つ選びなさい。`,
      mapSpecs,
      sharedMapLegend: CHOROPLETH_SHARED_LEGEND,
      choices,
      correctIndex,
      explanation: picked3
        .map((p, i) => `図 ${codes[i]}（${p.label}）：${p.explanation}`)
        .join(' '),
      steps: [
        'Step 1（濃色・薄色の対照地域を探す）：アフリカ・アジア・中南米・北米/西欧・豪州のどこで「高位（濃青）」と「低位（薄灰）」が反転しているかを確認する。',
        'Step 2（地域特例の切り分け）：南米が高位なら都市人口率や第3次割合、アフリカのみ突出高位なら出生率、内陸山岳国が高位なら標高など、決定的な違いで1枚を先に確定する。',
        'Step 3（残る2枚の比較）：先進国・新興工業国（中国・東欧等）・資源国の塗られ方の違いから残りを確定する。',
      ],
      relatedIso3s: ['USA', 'DEU', 'CHN', 'BRA', 'IND', 'NGA', 'AUS'].filter((iso) =>
        Boolean(countriesData[iso]),
      ),
    };
  }

  // 25%: 1枚の階級区分図（低位〜高位・単位一切なし）から4指標を当てる4択
  const indicators = shuffle(CHOROPLETH_MAP_INDICATORS);
  const targetSpec = indicators[0];
  const distractors = indicators.slice(1, 4);
  if (distractors.length < 3) return null;

  const choices = shuffle([targetSpec, ...distractors].map((d) => d.label));
  return {
    id: `drill_choro1_${nonce}`,
    genre: 'map_regional',
    genreLabel: '世界地図・階級区分図',
    domainTag: '地図統計読取',
    signature: `choro1:${targetSpec.id}`,
    promptTitle: '世界階級区分図（低位〜高位）の指標特定',
    promptBody:
      '図1は、世界各国の統計指標を四分位により4段階（低位〜高位）に階級区分したものである。この地図が表す指標として最も適当なものを一つ選びなさい。',
    mapSpec: {
      mode: 'choropleth',
      centerMode: 'pacific',
      fillByIso3: buildQuartileFillMap(allCountries, targetSpec),
      highlightIso3s: focusIso3 ? [focusIso3] : undefined,
      legend: CHOROPLETH_SHARED_LEGEND,
    },
    choices,
    correctIndex: choices.indexOf(targetSpec.label),
    explanation: targetSpec.explanation,
    relatedIso3s: ['USA', 'DEU', 'BRA', 'IND', 'NGA', 'AUS'].filter((iso) =>
      Boolean(countriesData[iso]),
    ),
  };
}

// ============================================================================
// C. 国内地域統計連動マップ（世界12カ国） ＋ 日本国内統計（純粋に県名・項目名当て）
// ============================================================================

function makeSubnationalStatMapQuestion(
  countriesData: Record<string, CountryData>,
  nonce: number,
  focusIso3?: string,
): GeneratedDrillQuestion | null {
  const pool = shuffle(SUBNATIONAL_STAT_MATRICES);
  const prioritized = focusIso3
    ? [
        ...pool.filter((m) => m.iso3 === focusIso3),
        ...pool.filter((m) => m.iso3 !== focusIso3),
      ]
    : pool;

  for (const statMat of prioritized) {
    const country = countriesData[statMat.iso3];
    const sub: SubnationalProfile | undefined = country?.subnational;
    if (!country || !sub) continue;

    const zoneById = new Map(sub.zones.map((z) => [z.id, z]));
    const validPairs = statMat.rows
      .map((sr) => ({ sr, zone: zoneById.get(sr.zoneId) }))
      .filter((p): p is { sr: (typeof statMat.rows)[number]; zone: NonNullable<typeof p.zone> } =>
        Boolean(p.zone),
      );
    if (validPairs.length < 3) continue;

    // 3地域を選んでシャッフル：地図記号は A, B, C、統計表行は ア, イ, ウ に独立シャッフル！
    const chosen3 = shuffle(validPairs).slice(0, 3);
    if (!hasHealthyVariance(chosen3.map((p) => ({ values: p.sr.values })))) continue;

    const mapOrdered = shuffle(chosen3); // A, B, C の順序
    const tableOrdered = shuffle(chosen3); // ア, イ, ウ の順序

    const mapCodes: [string, string, string] = ['A', 'B', 'C'];
    const tableCodes: [string, string, string] = ['ア', 'イ', 'ウ'];

    // Aがどの表記号に対応するかの正解タプル
    const expectedTableForMap = mapOrdered.map((mp) => {
      const tIdx = tableOrdered.findIndex((tp) => tp.sr.zoneId === mp.sr.zoneId);
      return tableCodes[tIdx];
    }) as [string, string, string];

    const { choices, correctIndex } = make6Permutations(mapCodes, expectedTableForMap);
    const cName = cleanCountryName(country.nameJa);

    return {
      id: `drill_substat_${nonce}`,
      genre: 'map_regional',
      genreLabel: '世界・国内地域×統計推論',
      domainTag: '地誌・国内統計',
      signature: `substat:${country.iso3}:${chosen3.map((c) => c.sr.zoneId).sort().join(',')}`,
      promptTitle: `【国内地域×統計】${cName}の地域区分と地域別統計`,
      promptBody: `下の図は、${cName}における3つの地域（A〜C）の位置を示し、表はそれらの地域に関する統計（ア〜ウ）をまとめたものである。図中の地域 A〜C と 表中の ア〜ウ との正しい組合せを一つ選びなさい。`,
      mapSpec: {
        mode: 'subnational',
        targetIso3: country.iso3,
        zones: mapOrdered.map((mp, idx) => ({
          label: mapCodes[idx],
          color: ZONE_COLORS[idx % ZONE_COLORS.length],
          lng: mp.zone.lng,
          lat: mp.zone.lat,
          polygon: mp.zone.polygon,
        })),
        boundaryLines: sub.boundaryLines.slice(0, 2).map((b) => ({
          color: b.color || '#dc2626',
          coordinates: b.coordinates,
        })),
      },
      table: {
        caption: `${statMat.title}（${statMat.unitNote}）`,
        headers: ['統計記号', ...statMat.colLabels],
        rows: tableOrdered.map((tp, i) => [
          tableCodes[i],
          ...tp.sr.values.map((v) => fmtNum(v)),
        ]),
      },
      choices,
      correctIndex,
      explanation: `${statMat.examPoint}`,
      detailNotes: mapOrdered.map((mp, idx) => {
        const tIdx = tableOrdered.findIndex((tp) => tp.sr.zoneId === mp.sr.zoneId);
        return `地図 ${mapCodes[idx]} ＝ 統計 ${tableCodes[tIdx]}（${mp.zone.name.split('（')[0]}：${statMat.colLabels
          .map((lbl, ci) => `${lbl.split('(')[0]} ${fmtNum(mp.sr.values[ci])}`)
          .join('／')}）`;
      }),
      relatedIso3s: [country.iso3],
    };
  }

  return null;
}

function makeJapanDomesticDrillQuestion(
  japanData: JapanGeographyDataset | null | undefined,
  nonce: number,
): GeneratedDrillQuestion | null {
  const allJapanMatrices: StatMatrixSpec[] = [
    ...JAPAN_PREF_STAT_MATRICES,
    ...extractJapanDomesticMatrices(japanData),
  ];
  if (allJapanMatrices.length === 0) return null;

  for (const mat of shuffle(allJapanMatrices)) {
    const canAskCols = mat.sameUnitAcrossCols && mat.colLabels.length >= 3;
    const askCols = canAskCols && Math.random() < 0.45;

    if (askCols) {
      // 項目名・品目名（カ・キ・ク）を当てる6択（一部列のみ抜粋）
      const colIdx = shuffle(mat.colLabels.map((_, i) => i)).slice(0, 3);
      const pickedRows = shuffle(mat.rows).slice(0, Math.min(5, mat.rows.length));
      const projected = pickedRows.map((r) => ({
        ...r,
        values: colIdx.map((ci) => r.values[ci]),
      }));
      if (!hasHealthyVariance(projected)) continue;

      const colCodes: [string, string, string] = ['カ', 'キ', 'ク'];
      const colNames = colIdx.map((ci) => mat.colLabels[ci]) as [string, string, string];
      const { choices, correctIndex } = make6Permutations(colCodes, colNames);

      return {
        id: `drill_jpn_col_${nonce}`,
        genre: 'map_regional',
        genreLabel: '日本国内統計（項目当て）',
        domainTag: '地誌・国内統計',
        signature: `jpn_col:${mat.id}:${colNames.slice().sort().join(',')}`,
        promptTitle: `【日本統計・項目判別】${mat.title}`,
        promptBody: `下の表中の カ〜ク は、${sortJa(colNames).join('、')} のいずれか（単位：${mat.unit}）を示している。項目名と カ〜ク との正しい組合せを一つ選びなさい。`,
        table: {
          caption: `${mat.title}（単位：${mat.unit}）`,
          headers: ['都道府県・地域', ...colCodes],
          rows: projected.map((r) => [cleanCountryName(r.countryName), ...r.values.map(fmtNum)]),
        },
        choices,
        correctIndex,
        explanation: mat.examPoint,
        detailNotes: colNames.map(
          (nm, i) =>
            `${colCodes[i]}＝${nm}（${projected.map((r) => `${cleanCountryName(r.countryName)}:${fmtNum(r.values[i])}`).join('・')}）`,
        ),
        relatedIso3s: ['JPN'],
        relatedSystematicId: mat.id.includes('power')
          ? 'sys_energy_mix_criteria'
          : mat.id.includes('industry')
            ? 'sys_weber_location'
            : undefined,
      };
    }

    // 都道府県名・工業地帯・年次（ア〜ウ）を当てる6択（必要なら列も3列前後に絞る）
    const selectedColsIdx =
      mat.colLabels.length > 4
        ? shuffle(mat.colLabels.map((_, i) => i))
            .slice(0, 3)
            .sort((a, b) => a - b)
        : mat.colLabels.map((_, i) => i);

    let chosenRows: typeof mat.rows | null = null;
    for (let attempt = 0; attempt < 20; attempt++) {
      const cand = shuffle(mat.rows)
        .slice(0, 3)
        .map((r) => ({ ...r, values: selectedColsIdx.map((ci) => r.values[ci]) }));
      if (hasHealthyVariance(cand)) {
        chosenRows = cand;
        break;
      }
    }
    if (!chosenRows) continue;

    const codes: [string, string, string] = ['ア', 'イ', 'ウ'];
    const names = chosenRows.map((r) => cleanCountryName(r.countryName)) as [string, string, string];
    const { choices, correctIndex } = make6Permutations(codes, names);
    const headerCols = selectedColsIdx.map((ci) => mat.colLabels[ci]);

    return {
      id: `drill_jpn_row_${nonce}`,
      genre: 'map_regional',
      genreLabel: '日本国内統計（県・地域当て）',
      domainTag: '地誌・国内統計',
      signature: `jpn_row:${mat.id}:${names.slice().sort().join(',')}`,
      promptTitle: `【日本統計・地域判別】${mat.title}`,
      promptBody: `下の表中の ア〜ウ は、${sortJa(names).join('、')} のいずれかを示したものである。名称と ア〜ウ との正しい組合せを一つ選びなさい。`,
      table: {
        caption: `${mat.title}（単位：${mat.unit}）`,
        headers: ['記号', ...headerCols],
        rows: chosenRows.map((r, i) => [codes[i], ...r.values.map(fmtNum)]),
      },
      choices,
      correctIndex,
      explanation: mat.examPoint,
      detailNotes: chosenRows.map(
        (r, i) =>
          `${codes[i]}＝${cleanCountryName(r.countryName)}（${headerCols
            .map((h, ci) => `${h.split('(')[0]} ${fmtNum(r.values[ci])}`)
            .join('／')}）`,
      ),
      relatedIso3s: ['JPN'],
      relatedSystematicId: mat.id.includes('power')
        ? 'sys_energy_mix_criteria'
        : mat.id.includes('industry')
          ? 'sys_weber_location'
          : undefined,
    };
  }

  return null;
}

export function makeSubnationalAndJapanQuestion(
  countriesData: Record<string, CountryData>,
  japanData: JapanGeographyDataset | null | undefined,
  nonce: number,
  focusIso3?: string,
): GeneratedDrillQuestion | null {
  if (focusIso3 === 'JPN') {
    return makeJapanDomesticDrillQuestion(japanData, nonce);
  }
  if (focusIso3 && SUBNATIONAL_STAT_MATRICES.some((m) => m.iso3 === focusIso3)) {
    return makeSubnationalStatMapQuestion(countriesData, nonce, focusIso3);
  }
  if (Math.random() < 0.52) {
    const jpnQ = makeJapanDomesticDrillQuestion(japanData, nonce);
    if (jpnQ) return jpnQ;
  }
  return makeSubnationalStatMapQuestion(countriesData, nonce, focusIso3);
}

// ============================================================================
// D. 地図地点連携 × 3都市雨温図／ハイサーグラフ比較（共テ最頻出形式）
// ============================================================================

export function makeClimateMapLinkedQuestion(
  countriesData: Record<string, CountryData>,
  nonce: number,
  focusIso3?: string,
): GeneratedDrillQuestion | null {
  const cityById = new Map<string, { country: CountryData; city: ClimateCity }>();
  for (const c of Object.values(countriesData)) {
    if (c.isBasicEntry) continue;
    for (const ct of c.climate.cities) {
      if (ct.monthlyTempC.length === 12 && ct.monthlyPrecipMm.length === 12) {
        cityById.set(ct.cityId, { country: c, city: ct });
      }
    }
  }

  const labelFor = (e: { country: CountryData; city: ClimateCity }) =>
    `${e.city.nameJa}（${cleanCountryName(e.country.nameJa)}）`;

  const cohorts = shuffle(CLIMATE_COHORT_SPECS);
  const prioritized = focusIso3
    ? [
        ...cohorts.filter((c) =>
          c.cityIds.some((id) => cityById.get(id)?.country.iso3 === focusIso3),
        ),
        ...cohorts.filter(
          (c) => !c.cityIds.some((id) => cityById.get(id)?.country.iso3 === focusIso3),
        ),
      ]
    : cohorts;

  for (const coh of prioritized) {
    const resolved = coh.cityIds
      .map((id) => cityById.get(id))
      .filter((x): x is { country: CountryData; city: ClimateCity } => Boolean(x));
    if (resolved.length < 3) continue;

    const sub3 = shuffle(resolved).slice(0, 3);
    const chartType: 'climograph' | 'hythergraph' =
      Math.random() < 0.35 ? 'hythergraph' : 'climograph';

    const mapCodes: [string, string, string] = ['A', 'B', 'C'];
    const graphCodes: [string, string, string] = ['ア', 'イ', 'ウ'];

    const mapEntries = shuffle(sub3);
    const graphToMapCode = sub3.map((gCity) => {
      const mIdx = mapEntries.findIndex((m) => m.city.cityId === gCity.city.cityId);
      return `${mapCodes[mIdx]}：${labelFor(gCity)}`;
    }) as [string, string, string];

    const { choices, correctIndex } = make6Permutations(graphCodes, graphToMapCode);

    return {
      id: `drill_cl_map_${nonce}`,
      genre: 'climate_coords',
      genreLabel: '雨温図・ハイサー・地図',
      domainTag: '自然・気候',
      signature: `cl_map:${coh.theme}:${sub3.map((s) => s.city.cityId).sort().join(',')}:${chartType}`,
      promptTitle: `世界地図の3地点（A〜C）× ${
        chartType === 'hythergraph' ? 'ハイサーグラフ' : '雨温図'
      }（ア〜ウ）判別`,
      promptBody: `下の世界地図上の地点 A〜C と、3つの${
        chartType === 'hythergraph' ? 'ハイサーグラフ（横軸:降水量・縦軸:気温）' : '雨温図'
      }（ア〜ウ、共通スケール）は、${coh.theme}に含まれる3都市を示したものである。図表 ア〜ウ に該当する地点と都市の正しい組合せを一つ選びなさい。`,
      mapSpec: {
        mode: 'point_markers',
        centerMode: 'pacific',
        showEquatorAndTropics: true,
        markers: mapEntries.map((ent, idx) => ({
          label: mapCodes[idx],
          lng: ent.city.lng,
          lat: ent.city.lat,
          color: POINT_COLORS[idx % POINT_COLORS.length],
        })),
      },
      climateChartType: chartType,
      climateCities: sub3.map((e, i) => ({
        label: `図表 ${graphCodes[i]}`,
        city: e.city,
        metaText: '',
      })),
      choices,
      correctIndex,
      explanation: coh.examPoint,
      detailNotes: sub3.map((p, i) => {
        const mIdx = mapEntries.findIndex((m) => m.city.cityId === p.city.cityId);
        return `図表 ${graphCodes[i]} ＝ 地点 ${mapCodes[mIdx]}（${labelFor(p)}）：${p.city.koppenCode}・標高 ${p.city.elevationM ?? '-'}m（${p.city.factors.slice(0, 2).join('・')}）`;
      }),
      relatedIso3s: sub3.map((p) => p.country.iso3),
    };
  }

  return null;
}

// ============================================================================
// E. 国際移動フロー矢印地図（world_rankings.flowMaps 10種）
// ============================================================================

export function makeFlowMapDrillQuestion(
  worldRankings: WorldRankingsDataset | null,
  nonce: number,
  focusIso3?: string,
): GeneratedDrillQuestion | null {
  const flowMaps = worldRankings?.flowMaps ?? [];
  if (flowMaps.length < 4) return null;

  const prioritized = focusIso3
    ? [
        ...flowMaps.filter((fm) =>
          fm.arcs.some((a) => a.fromIso3 === focusIso3 || a.toIso3 === focusIso3),
        ),
        ...flowMaps.filter(
          (fm) => !fm.arcs.some((a) => a.fromIso3 === focusIso3 || a.toIso3 === focusIso3),
        ),
      ]
    : shuffle(flowMaps);

  const targetFm = prioritized[0];
  if (!targetFm || targetFm.arcs.length < 3) return null;

  // 形式A（約65%）: 太さ可変の国際移動矢印図（ラベル非表示）を見て、テーマ・品目（4択）を当てる
  if (Math.random() < 0.65) {
    const cleanLabel = (title: string) => title.split('（')[0].trim();
    const answer = cleanLabel(targetFm.title);
    const distractors = shuffle(flowMaps.filter((fm) => fm.id !== targetFm.id))
      .map((fm) => cleanLabel(fm.title))
      .filter((t) => t !== answer)
      .slice(0, 3);
    if (distractors.length === 3) {
      const choices = shuffle([answer, ...distractors]);
      const maxVal = Math.max(1, ...targetFm.arcs.map((a) => a.value));
      const relatedSet = new Set<string>();
      for (const a of targetFm.arcs) {
        if (a.fromIso3 && EXAM_STANDARD_ISO3_SET.has(a.fromIso3)) relatedSet.add(a.fromIso3);
        if (a.toIso3 && EXAM_STANDARD_ISO3_SET.has(a.toIso3)) relatedSet.add(a.toIso3);
      }

      return {
        id: `drill_flow_theme_${nonce}`,
        genre: 'map_regional',
        genreLabel: '国際移動・貿易フロー図',
        domainTag: '地図統計・貿易移動',
        signature: `flow_theme:${targetFm.id}`,
        promptTitle: '世界の国際移動・貿易フロー図のテーマ特定',
        promptBody:
          '下の地図は、ある資源・農産物・工業製品または人の国際移動について、主な発着と規模（矢印の太さ）を示したものである。この図が示す移動テーマとして最も適当なものを一つ選びなさい。',
        mapSpec: {
          mode: 'flow_arrows',
          centerMode: targetFm.centerMode,
          showEquatorAndTropics: false,
          flowArcs: targetFm.arcs.map((a) => ({
            fromCoords: a.fromCoords,
            toCoords: a.toCoords,
            weight: 2 + (a.value / maxVal) * 5.5,
            color: a.color ?? '#2563eb',
          })),
        },
        choices,
        correctIndex: choices.indexOf(answer),
        explanation: targetFm.examPoint,
        detailNotes: targetFm.arcs.slice(0, 5).map(
          (a) => `${a.fromName} → ${a.toName}（${a.displayValue}）：${a.note}`,
        ),
        relatedIso3s: Array.from(relatedSet).slice(0, 5),
        relatedSystematicId: 'sys_global_value_chain',
      };
    }
  }

  // 形式B（約35%）: 異なる発着経路を持つ3本の矢印（ア〜ウ）のルート・輸送品目組合せ（6択）
  const candArcs = shuffle(targetFm.arcs).filter(
    (a) =>
      Number.isFinite(a.fromCoords[0]) &&
      Number.isFinite(a.fromCoords[1]) &&
      Number.isFinite(a.toCoords[0]) &&
      Number.isFinite(a.toCoords[1]),
  );
  const picked3: typeof candArcs = [];
  for (const a of candArcs) {
    const lbl = a.routeLabel ?? `${a.fromName} → ${a.toName}`;
    if (picked3.some((p) => (p.routeLabel ?? `${p.fromName} → ${p.toName}`) === lbl)) continue;
    const midLng = (a.fromCoords[0] + a.toCoords[0]) / 2;
    const midLat = (a.fromCoords[1] + a.toCoords[1]) / 2;
    const spaced = picked3.every((p) => {
      const pLng = (p.fromCoords[0] + p.toCoords[0]) / 2;
      const pLat = (p.fromCoords[1] + p.toCoords[1]) / 2;
      return Math.hypot(midLng - pLng, midLat - pLat) >= 16;
    });
    if (spaced) {
      picked3.push(a);
      if (picked3.length === 3) break;
    }
  }
  if (picked3.length < 3) return null;

  const codes: [string, string, string] = ['ア', 'イ', 'ウ'];
  const routeLabels = picked3.map(
    (a) => a.routeLabel ?? `${a.fromName} → ${a.toName}`,
  ) as [string, string, string];
  const { choices, correctIndex } = make6Permutations(codes, routeLabels);
  const maxVal = Math.max(1, ...picked3.map((a) => a.value));
  const relatedSet = new Set<string>();
  for (const a of picked3) {
    if (a.fromIso3 && EXAM_STANDARD_ISO3_SET.has(a.fromIso3)) relatedSet.add(a.fromIso3);
    if (a.toIso3 && EXAM_STANDARD_ISO3_SET.has(a.toIso3)) relatedSet.add(a.toIso3);
  }

  return {
    id: `drill_flow_arc_${nonce}`,
    genre: 'map_regional',
    genreLabel: '国際移動・輸送ルート',
    domainTag: '地図統計・貿易移動',
    signature: `flow_arc:${targetFm.id}:${routeLabels.slice().sort().join(',')}`,
    promptTitle: `国際フロー判別：${targetFm.title.split('（')[0]}`,
    promptBody: `次の世界地図上の矢印 ア〜ウ は、「${targetFm.title.split('（')[0]}」における ${sortJa(
      routeLabels,
    ).join('、')} のいずれかを示している。該当する記号 ア〜ウ との正しい組合せを一つ選びなさい。`,
    mapSpec: {
      mode: 'flow_arrows',
      centerMode: targetFm.centerMode,
      showEquatorAndTropics: false,
      flowArcs: picked3.map((a, i) => ({
        fromCoords: a.fromCoords,
        toCoords: a.toCoords,
        weight: 2.8 + (a.value / maxVal) * 4.2,
        color: ZONE_COLORS[i % ZONE_COLORS.length],
        label: codes[i],
      })),
    },
    choices,
    correctIndex,
    explanation: targetFm.examPoint,
    detailNotes: picked3.map(
      (a, i) => `${codes[i]}＝${routeLabels[i]}（${a.displayValue}）：${a.note}`,
    ),
    relatedIso3s: Array.from(relatedSet).slice(0, 5),
  };
}

// ============================================================================
// F. 自然地理レイヤー地図問題（国際河川・海流・造山帯山脈・海峡運河）
// ============================================================================

export function makeGeoFeaturesMapQuestion(
  layersGeoJson: FeatureCollection<Geometry, GeoLayerProperties> | null | undefined,
  nonce: number,
): GeneratedDrillQuestion | null {
  if (!layersGeoJson?.features) return null;

  const targetType = shuffle(['river', 'ocean_current', 'mountain_range', 'strait_canal'] as const)[0];
  const feats = layersGeoJson.features.filter((f) => f.properties?.layerType === targetType);
  if (feats.length < 3) return null;

  const cleanFeatureName = (nm: string) => nm.split('（')[0].trim();

  if (targetType === 'strait_canal') {
    const pts: { name: string; lng: number; lat: number; summary: string; isos: string[] }[] = [];
    for (const f of shuffle(feats)) {
      if (f.geometry.type !== 'Point') continue;
      const [lng, lat] = f.geometry.coordinates as [number, number];
      const name = cleanFeatureName(f.properties.nameJa);
      if (pts.some((p) => p.name === name || Math.hypot(p.lng - lng, p.lat - lat) < 12)) continue;
      pts.push({
        name,
        lng,
        lat,
        summary: f.properties.summary,
        isos: (f.properties.relatedCountries ?? []).filter((x) => EXAM_STANDARD_ISO3_SET.has(x)),
      });
      if (pts.length === 3) break;
    }
    if (pts.length < 3) return null;

    const codes: [string, string, string] = ['ア', 'イ', 'ウ'];
    const names = pts.map((p) => p.name) as [string, string, string];
    const { choices, correctIndex } = make6Permutations(codes, names);

    return {
      id: `drill_geo_strait_${nonce}`,
      genre: 'map_regional',
      genreLabel: '世界の海峡・運河マップ',
      domainTag: '自然・交通地形',
      signature: `geo_strait:${names.slice().sort().join(',')}`,
      promptTitle: '世界の重要海峡・国際運河の位置判別',
      promptBody: `下の世界地図上の地点 ア〜ウ は、${sortJa(names).join('、')} のいずれかを示している。名称と ア〜ウ との正しい組合せを一つ選びなさい。`,
      mapSpec: {
        mode: 'point_markers',
        centerMode: 'pacific',
        showEquatorAndTropics: true,
        markers: pts.map((p, i) => ({
          label: codes[i],
          lng: p.lng,
          lat: p.lat,
          color: ZONE_COLORS[i % ZONE_COLORS.length],
        })),
      },
      choices,
      correctIndex,
      explanation: pts.map((p, i) => `${codes[i]}（${p.name}）：${p.summary}`).join(' '),
      detailNotes: pts.map((p, i) => `${codes[i]}＝${p.name}：${p.summary}`),
      relatedIso3s: Array.from(new Set(pts.flatMap((p) => p.isos))).slice(0, 5),
      relatedSystematicId: 'sys_transport_tourism',
    };
  }

  // LineString / MultiLineString 系の河川・海流・山脈
  const lineItems: {
    name: string;
    rawName: string;
    segments: [number, number][][];
    labelCoord: [number, number];
    summary: string;
    isos: string[];
  }[] = [];

  for (const f of shuffle(feats)) {
    const geom = f.geometry;
    let segments: [number, number][][] = [];
    if (geom.type === 'LineString') {
      segments = [geom.coordinates as [number, number][]];
    } else if (geom.type === 'MultiLineString') {
      segments = geom.coordinates as [number, number][][];
    }
    if (segments.length === 0 || segments[0].length < 2) continue;
    const mainSeg = segments.reduce((a, b) => (b.length > a.length ? b : a), segments[0]);
    const midPt = mainSeg[Math.floor(mainSeg.length / 2)];
    if (!Number.isFinite(midPt[0]) || !Number.isFinite(midPt[1])) continue;

    const cleanNm = cleanFeatureName(f.properties.nameJa);
    if (
      lineItems.some(
        (it) =>
          it.name === cleanNm ||
          Math.hypot(it.labelCoord[0] - midPt[0], it.labelCoord[1] - midPt[1]) < 15,
      )
    ) {
      continue;
    }

    lineItems.push({
      name: cleanNm,
      rawName: f.properties.nameJa,
      segments,
      labelCoord: midPt,
      summary: f.properties.summary,
      isos: (f.properties.relatedCountries ?? []).filter((x) => EXAM_STANDARD_ISO3_SET.has(x)),
    });
    if (lineItems.length === 3) break;
  }

  if (lineItems.length < 3) return null;

  const typeTitle =
    targetType === 'river'
      ? '世界の国際河川・大河'
      : targetType === 'ocean_current'
        ? '世界の主要海流（暖流・寒流）'
        : '世界の大地形・主要山脈';
  const codes: [string, string, string] = ['ア', 'イ', 'ウ'];

  // 海流の場合は約40%で「名称＋暖流/寒流」を含む判別にする（ただし問題図側では全線同系太線で描き色ヒントを出さない）
  const names = lineItems.map((it) => it.name) as [string, string, string];
  const { choices, correctIndex } = make6Permutations(codes, names);

  return {
    id: `drill_geo_${targetType}_${nonce}`,
    genre: 'map_regional',
    genreLabel: typeTitle,
    domainTag: '自然・交通地形',
    signature: `geo_${targetType}:${names.slice().sort().join(',')}`,
    promptTitle: `${typeTitle}の位置と特徴判別`,
    promptBody: `下の世界地図上の太線 ア〜ウ は、${sortJa(names).join('、')} のいずれかを示している。名称と ア〜ウ との正しい組合せを一つ選びなさい。`,
    mapSpec: {
      mode: 'geo_features',
      centerMode: 'pacific',
      showEquatorAndTropics: true,
      geoLines: lineItems.map((it, i) => ({
        label: codes[i],
        color: ZONE_COLORS[i % ZONE_COLORS.length],
        segments: it.segments,
        labelCoord: it.labelCoord,
        dashed: targetType === 'ocean_current',
      })),
    },
    choices,
    correctIndex,
    explanation: lineItems.map((it, i) => `${codes[i]}（${it.rawName}）：${it.summary}`).join(' '),
    detailNotes: lineItems.map((it, i) => `${codes[i]}＝${it.rawName}：${it.summary}`),
    relatedIso3s: Array.from(new Set(lineItems.flatMap((it) => it.isos))).slice(0, 5),
    relatedSystematicId:
      targetType === 'river'
        ? 'sys_international_rivers'
        : targetType === 'mountain_range'
          ? 'sys_macro_landforms_erosion'
          : 'sys_koppen_rules',
  };
}

// ============================================================================
// G. 全158都市を用いた動的気候比較（同緯度帯・標高差・南北半球対比）
// ============================================================================

export function makeDynamicClimateQuestion(
  countriesData: Record<string, CountryData>,
  nonce: number,
  focusIso3?: string,
): GeneratedDrillQuestion | null {
  const allEntries: { country: CountryData; city: ClimateCity }[] = [];
  for (const c of Object.values(countriesData)) {
    if (c.isBasicEntry || !EXAM_STANDARD_ISO3_SET.has(c.iso3)) continue;
    for (const ct of c.climate.cities) {
      if (ct.monthlyTempC.length === 12 && ct.monthlyPrecipMm.length === 12) {
        allEntries.push({ country: c, city: ct });
      }
    }
  }
  if (allEntries.length < 3) return null;

  const climateDiff = (a: ClimateCity, b: ClimateCity) => {
    const tempD = a.monthlyTempC.reduce((acc, t, i) => acc + Math.abs(t - b.monthlyTempC[i]), 0) / 12;
    const precD = a.monthlyPrecipMm.reduce((acc, p, i) => acc + Math.abs(p - b.monthlyPrecipMm[i]), 0) / 12;
    return tempD >= 3.2 || precD >= 32;
  };

  const modes = ['same_latitude', 'highland_vs_lowland', 'diverse_global'] as const;
  const pickMode = focusIso3 ? 'diverse_global' : shuffle([...modes])[0];
  let chosen3: typeof allEntries | null = null;
  let themeTitle = '世界各地の3都市比較';

  for (let attempt = 0; attempt < 25; attempt++) {
    let seedPool = shuffle(allEntries);
    if (focusIso3) {
      const fCities = seedPool.filter((e) => e.country.iso3 === focusIso3);
      if (fCities.length > 0) {
        seedPool = [fCities[0], ...seedPool.filter((e) => e.country.iso3 !== focusIso3)];
      }
    }

    if (pickMode === 'same_latitude') {
      const anchor = seedPool[0];
      const peers = seedPool.filter(
        (e) =>
          e.city.cityId !== anchor.city.cityId &&
          Math.abs(e.city.lat - anchor.city.lat) <= 11 &&
          Math.abs(e.city.lng - anchor.city.lng) >= 22 &&
          e.city.koppenCode !== anchor.city.koppenCode,
      );
      const tri = [anchor];
      for (const p of peers) {
        if (tri.every((t) => t.city.koppenCode !== p.city.koppenCode && climateDiff(t.city, p.city))) {
          tri.push(p);
          if (tri.length === 3) break;
        }
      }
      if (tri.length === 3) {
        chosen3 = tri;
        themeTitle = `同緯度帯（${Math.round(Math.min(...tri.map((t) => t.city.lat)))}°〜${Math.round(
          Math.max(...tri.map((t) => t.city.lat)),
        )}°付近）における西岸・内陸・東岸の気候対比`;
        break;
      }
    } else if (pickMode === 'highland_vs_lowland') {
      const highlands = seedPool.filter(
        (e) => (e.city.elevationM ?? 0) >= 1200 && Math.abs(e.city.lat) <= 34,
      );
      if (highlands.length > 0) {
        const hi = highlands[0];
        const lows = seedPool.filter(
          (e) =>
            (e.city.elevationM ?? 0) <= 350 &&
            Math.abs(e.city.lat - hi.city.lat) <= 20 &&
            e.city.koppenCode !== hi.city.koppenCode,
        );
        const tri = [hi];
        for (const lw of lows) {
          if (tri.every((t) => t.country.iso3 !== lw.country.iso3 && climateDiff(t.city, lw.city))) {
            tri.push(lw);
            if (tri.length === 3) break;
          }
        }
        if (tri.length === 3) {
          chosen3 = tri;
          themeTitle = '低〜亜熱帯における標高差・海陸分布による気候対比';
          break;
        }
      }
    }

    // 広域多様な3都市（気候区分・気温降水パターンが明確に異なる）
    const tri: typeof allEntries = [seedPool[0]];
    for (const cand of seedPool.slice(1)) {
      if (
        tri.every(
          (t) =>
            t.country.iso3 !== cand.country.iso3 &&
            t.city.koppenCode !== cand.city.koppenCode &&
            climateDiff(t.city, cand.city),
        )
      ) {
        tri.push(cand);
        if (tri.length === 3) break;
      }
    }
    if (tri.length === 3) {
      chosen3 = tri;
      themeTitle = '緯度・大陸位置・海流・降水季節性が異なる3都市';
      break;
    }
  }

  if (!chosen3) return null;

  const sub3 = shuffle(chosen3);
  const mapEntries = shuffle(sub3);
  const chartType: 'climograph' | 'hythergraph' =
    Math.random() < 0.35 ? 'hythergraph' : 'climograph';
  const mapCodes: [string, string, string] = ['A', 'B', 'C'];
  const graphCodes: [string, string, string] = ['ア', 'イ', 'ウ'];

  const labelFor = (e: { country: CountryData; city: ClimateCity }) =>
    `${e.city.nameJa}（${cleanCountryName(e.country.nameJa)}）`;

  const graphToMapCode = sub3.map((gCity) => {
    const mIdx = mapEntries.findIndex((m) => m.city.cityId === gCity.city.cityId);
    return `${mapCodes[mIdx]}：${labelFor(gCity)}`;
  }) as [string, string, string];

  const { choices, correctIndex } = make6Permutations(graphCodes, graphToMapCode);

  return {
    id: `drill_cl_dyn_${nonce}`,
    genre: 'climate_coords',
    genreLabel: '雨温図・ハイサー・地図',
    domainTag: '自然・気候',
    signature: `cl_dyn:${sub3.map((s) => s.city.cityId).sort().join(',')}:${chartType}`,
    promptTitle: `世界地図の3地点（A〜C）× ${
      chartType === 'hythergraph' ? 'ハイサーグラフ' : '雨温図'
    }（ア〜ウ）`,
    promptBody: `下の世界地図上の地点 A〜C と、3つの${
      chartType === 'hythergraph' ? 'ハイサーグラフ（横軸:降水量・縦軸:気温）' : '雨温図'
    }（ア〜ウ、共通スケール）は、「${themeTitle}」の3都市を示したものである。図表 ア〜ウ に該当する地点と都市の正しい組合せを一つ選びなさい。`,
    mapSpec: {
      mode: 'point_markers',
      centerMode: 'pacific',
      showEquatorAndTropics: true,
      markers: mapEntries.map((ent, idx) => ({
        label: mapCodes[idx],
        lng: ent.city.lng,
        lat: ent.city.lat,
        color: POINT_COLORS[idx % POINT_COLORS.length],
      })),
    },
    climateChartType: chartType,
    climateCities: sub3.map((e, i) => ({
      label: `図表 ${graphCodes[i]}`,
      city: e.city,
      metaText: '',
    })),
    choices,
    correctIndex,
    explanation: `テーマ「${themeTitle}」：${sub3
      .map(
        (p, i) =>
          `${graphCodes[i]}=${labelFor(p)}(${p.city.koppenCode}・標高${p.city.elevationM ?? '-'}m・${p.city.factors[0] ?? ''})`,
      )
      .join('／')}`,
    detailNotes: sub3.map((p, i) => {
      const mIdx = mapEntries.findIndex((m) => m.city.cityId === p.city.cityId);
      return `図表 ${graphCodes[i]} ＝ 地点 ${mapCodes[mIdx]}（${labelFor(p)}）：${p.city.koppenCode}・緯度 ${p.city.lat.toFixed(1)}°・標高 ${p.city.elevationM ?? '-'}m（${p.city.factors.slice(0, 2).join('・')}）`;
    }),
    relatedIso3s: sub3.map((p) => p.country.iso3),
  };
}

// ============================================================================
// H. 都市階層・プライメートシティ分析（121カ国の topCities データ活用）
// ============================================================================

export function makePrimateCityQuestion(
  countriesData: Record<string, CountryData>,
  nonce: number,
  preferScatter = false,
): GeneratedDrillQuestion | null {
  const pool: {
    iso3: string;
    nameJa: string;
    c1Name: string;
    c2Name: string;
    p1: number;
    p2: number;
    ratio: number;
    shareTotalPct: number;
    isPrimate: boolean;
  }[] = [];

  for (const c of Object.values(countriesData)) {
    if (c.isBasicEntry || !EXAM_STANDARD_ISO3_SET.has(c.iso3)) continue;
    const cities = c.topCities;
    const totPopMan = (c.stats?.population ?? 0) / 10000;
    if (!cities || cities.length < 2 || totPopMan <= 0) continue;
    const p1 = cities[0].metroPopMan ?? cities[0].popMan;
    const p2 = cities[1].metroPopMan ?? cities[1].popMan;
    if (p1 <= 30 || p2 <= 10 || p1 < p2) continue;
    const ratio = p1 / p2;
    pool.push({
      iso3: c.iso3,
      nameJa: cleanCountryName(c.nameJa),
      c1Name: cities[0].nameJa,
      c2Name: cities[1].nameJa,
      p1,
      p2,
      ratio,
      shareTotalPct: Number(((p1 / totPopMan) * 100).toFixed(1)),
      isPrimate: ratio >= 2.7,
    });
  }

  const primates = shuffle(pool.filter((x) => x.isPrimate));
  const polycentrics = shuffle(pool.filter((x) => x.ratio <= 1.85));
  if (primates.length < 2 || polycentrics.length < 2) return null;

  const picked = shuffle([primates[0], primates[1], polycentrics[0], polycentrics[1]]);
  // 互いにアーキタイプやサイズ差が明確になるように調整
  const distinctArch = new Set(picked.map((p) => COUNTRY_ARCHETYPE_MAP[p.iso3] ?? p.iso3));
  if (distinctArch.size < 3) return null;

  if (preferScatter) {
    // 散布図形式：必ず左上順（ア〜エ）でソート！
    const use3 = Math.random() < 0.55;
    const rawTargets = use3 ? picked.slice(0, 3) : picked;
    const xs = rawTargets.map((p) => p.p1);
    const ys = rawTargets.map((p) => p.p2);
    const xMin = Math.min(...xs);
    const xSpan = Math.max(1e-6, Math.max(...xs) - xMin);
    const yMax = Math.max(...ys);
    const ySpan = Math.max(1e-6, yMax - Math.min(...ys));
    const sorted = [...rawTargets].sort((a, b) => {
      const sa = (a.p1 - xMin) / xSpan + (yMax - a.p2) / ySpan;
      const sb = (b.p1 - xMin) / xSpan + (yMax - b.p2) / ySpan;
      return sa - sb;
    });

    if (sorted.length === 3) {
      const codes: [string, string, string] = ['ア', 'イ', 'ウ'];
      const names = sorted.map((s) => s.nameJa) as [string, string, string];
      const { choices, correctIndex } = make6Permutations(codes, names);

      return {
        id: `drill_primate_sc_${nonce}`,
        genre: 'graph_analysis',
        genreLabel: '都市階層・散布図分析',
        domainTag: 'グラフ・推移分析',
        signature: `primate_sc3:${sorted.map((s) => s.iso3).sort().join(',')}`,
        promptTitle: '第1位都市・第2位都市の人口規模と都市体系',
        promptBody: `次の散布図中の ア〜ウ は、${sortJa(names).join('、')} のいずれかにおける最大都市圏と第2位都市圏の人口（単位：万人、破線は第1位＝第2位）を示している。国名と ア〜ウ との正しい組合せを一つ選びなさい。`,
        scatterPlot: {
          title: '最大都市人口 × 第2位都市人口（万人）',
          xLabel: '第1位都市の人口規模（万人）',
          yLabel: '第2位都市の人口規模（万人）',
          backgroundPoints: [],
          showDiagonal: true,
          diagonalLabel: '第1位＝第2位',
          targetPoints: sorted.map((s, i) => ({
            code: codes[i],
            x: s.p1,
            y: s.p2,
            color: POINT_COLORS[i],
          })),
        },
        choices,
        correctIndex,
        explanation:
          '第1位都市が第2位都市の約3倍以上に突出する「プライメートシティ（一極集中型）」は対角線から右下へ大きく離れ、多核分散型・連邦国家（ドイツ・米国・豪州・伊等）は第2位都市も大きく上方に位置する。',
        detailNotes: sorted.map(
          (s, i) =>
            `${codes[i]}＝${s.nameJa}（1位 ${s.c1Name} ${s.p1.toLocaleString()}万人 ／ 2位 ${s.c2Name} ${s.p2.toLocaleString()}万人、倍率 ${s.ratio.toFixed(1)}倍）`,
        ),
        relatedIso3s: sorted.map((s) => s.iso3),
      };
    }

    const codes = ['ア', 'イ', 'ウ', 'エ'];
    const targetIdx = Math.floor(Math.random() * sorted.length);
    const target = sorted[targetIdx];
    return {
      id: `drill_primate_sc_${nonce}`,
      genre: 'graph_analysis',
      genreLabel: '都市階層・散布図分析',
      domainTag: 'グラフ・推移分析',
      signature: `primate_sc4:${sorted.map((s) => s.iso3).sort().join(',')}:${target.iso3}`,
      promptTitle: '都市規模と一極集中／多極分散型の識別',
      promptBody: `次の散布図中の ア〜エ は、${sortJa(sorted.map((s) => s.nameJa)).join('、')} のいずれかを示している。「${target.nameJa}」に該当する点を一つ選びなさい。`,
      scatterPlot: {
        title: '最大都市人口 × 第2位都市人口（万人）',
        xLabel: '第1位都市の人口規模（万人）',
        yLabel: '第2位都市の人口規模（万人）',
        backgroundPoints: [],
        showDiagonal: true,
        diagonalLabel: '第1位＝第2位',
        targetPoints: sorted.map((s, i) => ({
          code: codes[i],
          x: s.p1,
          y: s.p2,
          color: POINT_COLORS[i],
        })),
      },
      choices: codes.slice(0, sorted.length),
      correctIndex: targetIdx,
      explanation: `正解は ${codes[targetIdx]}（${target.nameJa}：1位 ${target.c1Name} ${target.p1.toLocaleString()}万人、2位 ${target.c2Name} ${target.p2.toLocaleString()}万人）。歴史的な首都一極集中か連邦・多極型かで見分ける。`,
      detailNotes: sorted.map(
        (s, i) =>
          `${codes[i]}＝${s.nameJa}（1位 ${s.c1Name} ${s.p1.toLocaleString()}万 / 2位 ${s.c2Name} ${s.p2.toLocaleString()}万）`,
      ),
      relatedIso3s: sorted.map((s) => s.iso3),
    };
  }

  // 統計表形式（3国6択）
  const sub3 = picked.slice(0, 3);
  const codes: [string, string, string] = ['ア', 'イ', 'ウ'];
  const names = sub3.map((s) => s.nameJa) as [string, string, string];
  const { choices, correctIndex } = make6Permutations(codes, names);

  return {
    id: `drill_primate_tbl_${nonce}`,
    genre: 'stat_table',
    genreLabel: '都市規模・プライメート比較',
    domainTag: '統計・経済貿易',
    signature: `primate_tbl:${sub3.map((s) => s.iso3).sort().join(',')}`,
    promptTitle: '主要国の第1位・第2位都市人口規模の比較',
    promptBody: `次の表中の ア〜ウ は、${sortJa(names).join('、')} のいずれかにおける上位2都市の人口規模と特徴を示したものである。国名と ア〜ウ との正しい組合せを一つ選びなさい。`,
    table: {
      caption: '上位2都市圏の人口規模と一極集中度',
      headers: ['記号', '第1位都市(万人)', '第2位都市(万人)', '第1位/総人口シェア(%)'],
      rows: sub3.map((s, i) => [codes[i], fmtNum(s.p1), fmtNum(s.p2), fmtNum(s.shareTotalPct)]),
    },
    choices,
    correctIndex,
    explanation:
      '第1位都市と第2位都市の人口比（プライマシー比）および総人口に対する首都圏集中率から、一極集中型と二眼レフ・多核分散型の違いを判別する。',
    detailNotes: sub3.map(
      (s, i) =>
        `${codes[i]}＝${s.nameJa}（1位 ${s.c1Name}:${s.p1}万人 ／ 2位 ${s.c2Name}:${s.p2}万人 ／ 集中率 ${s.shareTotalPct}%）`,
    ),
    relatedIso3s: sub3.map((s) => s.iso3),
  };
}

// ============================================================================
// I. 25カ国長期人口推移グラフ（stats.popHistory 1960〜2024年、直近上順 1〜4）
// ============================================================================

export function makePopHistoryLineQuestion(
  countriesData: Record<string, CountryData>,
  nonce: number,
  focusIso3?: string,
): GeneratedDrillQuestion | null {
  const pool = Object.values(countriesData).filter(
    (c) =>
      !c.isBasicEntry &&
      EXAM_STANDARD_ISO3_SET.has(c.iso3) &&
      c.stats?.popHistory &&
      c.stats.popHistory.length >= 6,
  );
  if (pool.length < 3) return null;

  // 同じ年ラベル列（例えば先頭年と最終年が揃っている国）を基準にする
  const baseYears = pool[0].stats!.popHistory!.map((p) => p.year);
  const aligned = shuffle(
    pool.filter((c) => {
      const ys = c.stats!.popHistory!.map((p) => p.year);
      return ys.length === baseYears.length && ys[0] === baseYears[0] && ys[ys.length - 1] === baseYears[ys.length - 1];
    }),
  );
  if (aligned.length < 3) return null;

  const prioritized =
    focusIso3 && aligned.some((c) => c.iso3 === focusIso3)
      ? [aligned.find((c) => c.iso3 === focusIso3)!, ...aligned.filter((c) => c.iso3 !== focusIso3)]
      : aligned;

  const wantCount = prioritized.length >= 4 && Math.random() < 0.45 ? 4 : 3;
  const scale = Math.max(
    1,
    ...prioritized.flatMap((c) => c.stats!.popHistory!.map((p) => p.popMan)),
  );
  const picked: CountryData[] = [];
  for (const c of prioritized) {
    const vals = c.stats!.popHistory!.map((p) => p.popMan);
    const distinct = picked.every((p) => {
      if ((COUNTRY_ARCHETYPE_MAP[p.iso3] ?? p.iso3) === (COUNTRY_ARCHETYPE_MAP[c.iso3] ?? c.iso3)) {
        return false;
      }
      const pVals = p.stats!.popHistory!.map((x) => x.popMan);
      const lastDiff = Math.abs(vals[vals.length - 1] - pVals[pVals.length - 1]);
      const maxRatioDiff = Math.max(...vals.map((v, i) => Math.abs(v - pVals[i]) / Math.max(100, Math.max(v, pVals[i]))));
      return lastDiff >= 800 && maxRatioDiff >= 0.22;
    });
    if (distinct) {
      picked.push(c);
      if (picked.length === wantCount) break;
    }
  }
  if (picked.length < wantCount || scale <= 0) return null;

  // 一番直近（最終年次）の人口が大きいものから順に上から 1, 2, 3 (, 4) を付ける
  const sorted = [...picked].sort((a, b) => {
    const ha = a.stats!.popHistory!;
    const hb = b.stats!.popHistory!;
    const da = ha[ha.length - 1].popMan;
    const db = hb[hb.length - 1].popMan;
    if (Math.abs(db - da) > 1e-6) return db - da;
    return hb[hb.length - 2].popMan - ha[ha.length - 2].popMan;
  });

  const names = sorted.map((c) => cleanCountryName(c.nameJa));
  if (sorted.length === 3) {
    const codes: [string, string, string] = ['1', '2', '3'];
    const names3 = names as [string, string, string];
    const { choices, correctIndex } = make6Permutations(codes, names3);
    return {
      id: `drill_pophist_${nonce}`,
      genre: 'graph_analysis',
      genreLabel: '人口推移グラフ読取',
      domainTag: 'グラフ・推移分析',
      signature: `pophist3:${sorted.map((c) => c.iso3).sort().join(',')}`,
      promptTitle: `長期人口推移（${baseYears[0]}〜${baseYears[baseYears.length - 1]}年）の判別`,
      promptBody: `次の折れ線グラフの 1〜3 は、${sortJa(names3).join('、')} のいずれかにおける総人口（単位：万人）の長期推移を示している。国名と 1〜3 との正しい組合せを一つ選びなさい。`,
      lineTrend: {
        title: '総人口の長期推移',
        unit: '万人',
        xLabels: baseYears,
        series: sorted.map((c, i) => ({
          code: codes[i],
          values: c.stats!.popHistory!.map((p) => p.popMan),
          color: ZONE_COLORS[i % ZONE_COLORS.length],
        })),
      },
      choices,
      correctIndex,
      explanation:
        '1960年から現代にかけての総人口増加倍率（サハラ以南アフリカ・南アジアの人口爆発 vs 東アジア・欧州の頭打ち/減少）と現在の人口規模（億人規模）を組み合わせて識別する。',
      detailNotes: sorted.map((c, i) => {
        const h = c.stats!.popHistory!;
        return `${codes[i]}＝${names3[i]}：${h[0].year}年 ${h[0].popMan.toLocaleString()}万人 → ${h[h.length - 1].year}年 ${h[h.length - 1].popMan.toLocaleString()}万人（出生率 ${c.stats?.fertilityRate?.toFixed(2) ?? '-'}）`;
      }),
      relatedIso3s: sorted.map((c) => c.iso3),
    };
  }

  // 4本時：2カ国の番号組合せ4択
  const codes4 = ['1', '2', '3', '4'];
  const pairIdx = shuffle([0, 1, 2, 3]).slice(0, 2);
  const iA = pairIdx[0];
  const iB = pairIdx[1];
  const ansText = `${names[iA]}：${codes4[iA]}　／　${names[iB]}：${codes4[iB]}`;
  const alt = [
    `${names[iA]}：${codes4[iB]}　／　${names[iB]}：${codes4[iA]}`,
    `${names[iA]}：${codes4[iA]}　／　${names[iB]}：${codes4[(iB + 1) % 4 === iA ? (iB + 2) % 4 : (iB + 1) % 4]}`,
    `${names[iA]}：${codes4[(iA + 1) % 4 === iB ? (iA + 2) % 4 : (iA + 1) % 4]}　／　${names[iB]}：${codes4[iB]}`,
  ];
  const choices = shuffle(Array.from(new Set([ansText, ...alt])));
  if (choices.length < 4) return null;

  return {
    id: `drill_pophist_${nonce}`,
    genre: 'graph_analysis',
    genreLabel: '人口推移グラフ読取',
    domainTag: 'グラフ・推移分析',
    signature: `pophist4:${sorted.map((c) => c.iso3).sort().join(',')}`,
    promptTitle: `4カ国の長期人口推移（${baseYears[0]}〜${baseYears[baseYears.length - 1]}年）判別`,
    promptBody: `次の折れ線グラフの 1〜4 は、${sortJa(names).join('、')} のいずれかにおける総人口（単位：万人）の推移を示している。「${names[iA]}」と「${names[iB]}」に該当する番号の組合せを一つ選びなさい。`,
    lineTrend: {
      title: '総人口の長期推移',
      unit: '万人',
      xLabels: baseYears,
      series: sorted.map((c, i) => ({
        code: codes4[i],
        values: c.stats!.popHistory!.map((p) => p.popMan),
        color: ZONE_COLORS[i % ZONE_COLORS.length],
      })),
    },
    choices,
    correctIndex: choices.indexOf(ansText),
    explanation:
      '人口増加率（伸びの傾き）と現在の絶対人口規模の両面から4カ国を判別する（ナイジェリア・エチオピア・パキスタン等の急伸 vs 先進国の緩やかな増加・減少）。',
    detailNotes: sorted.map((c, i) => {
      const h = c.stats!.popHistory!;
      return `${codes4[i]}＝${names[i]}：${h[0].year}年 ${h[0].popMan.toLocaleString()}万 → ${h[h.length - 1].year}年 ${h[h.length - 1].popMan.toLocaleString()}万`;
    }),
    relatedIso3s: sorted.map((c) => c.iso3),
  };
}
