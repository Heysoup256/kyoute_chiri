import type { CountryData, JapanGeographyDataset } from '../../types/schema_v1';
import type { StatMatrixSpec } from './statMatrices';

export interface UnseenDeductionSpec extends StatMatrixSpec {
  themeCategory: string;
  inferenceAxis: string;
  leadContext: string;
  cueByIso3: Record<string, string>;
}

/**
 * 共通テスト特有の「見たことがない統計指標でも、気候・宗教・所得・産業構造などの
 * 地理的因果関係から論理的に推論して解ける」12分野のマトリックス定義。
 * すべての列は同一単位（% または 時間/日）で揃え、スパース（ほぼ0）列を作らない設計。
 */
export const UNSEEN_DEDUCTION_MATRICES: UnseenDeductionSpec[] = [
  {
    id: 'unseen_sunshine_season',
    title: '季節別・月平均日照時間（1月・7月・年間平均）',
    unit: '時間/日',
    sameUnitAcrossCols: true,
    colLabels: ['1月平均日照', '7月平均日照', '年平均日照'],
    themeCategory: '自然・気候の因果',
    inferenceAxis: '緯度による昼長差・雨季(季節風)・亜熱帯高圧帯',
    leadContext:
      '各地点（代表都市圏）における1月と7月の日照時間（1日あたり平均）および年間平均を比較したデータである。',
    examPoint:
      '7月に日照が極端に短いのは「南西モンスーンで豪雨季となるインド」または「冬の南半球（オーストラリア）」。1月が極短・7月長は「高緯度（ノルウェー）」、夏に雲がなく年平均も突出するのは「乾燥帯〜地中海性気候（エジプト・イタリア）」。',
    rows: [
      { iso3: 'NOR', countryName: 'ノルウェー', values: [1.5, 8.2, 4.7] },
      { iso3: 'EGY', countryName: 'エジプト', values: [7.2, 11.8, 9.7] },
      { iso3: 'ITA', countryName: 'イタリア', values: [4.3, 10.9, 7.2] },
      { iso3: 'IND', countryName: 'インド', values: [9.0, 2.5, 6.9] },
      { iso3: 'AUS', countryName: 'オーストラリア', values: [9.1, 4.5, 6.5] },
      { iso3: 'SGP', countryName: 'シンガポール', values: [5.6, 6.1, 5.6] },
      { iso3: 'JPN', countryName: '日本', values: [6.2, 5.0, 5.5] },
    ],
    cueByIso3: {
      NOR: '高緯度のため1月の昼間が極端に短く（1.5時間）、夏至前後の7月は白夜に近い長日となる。',
      EGY: '亜熱帯高圧帯の強い影響で年間を通じ晴天率が極めて高く、年平均が9.7時間と群を抜く。',
      ITA: '地中海性気候（Cs）のため夏の7月は乾燥・快晴で日照10時間超、冬1月は偏西風と低気圧で雲が増える。',
      IND: '夏（7月）は湿潤な南西季節風に伴うモンスーン豪雨で日照が2.5時間へ急減し、乾季の冬（1月）に9.0時間となる。',
      AUS: '南半球に位置するため、1月（真夏）の日照時間が長く、7月（真冬）に短くなる季節の逆転が起きる。',
      SGP: '赤道直下で昼夜の長さの変化がほぼなく、スコール（対流性降雨）に伴う雲のため年間を通じ5〜6時間前後で安定する。',
      JPN: '冬（1月）は太平洋側で晴天が多く日照が長めだが、夏（7月）前半の梅雨・曇天の影響が表れ季節差が緩やか。',
    },
  },
  {
    id: 'unseen_alcohol_mix',
    title: '成人酒類消費に占める酒類カテゴリー別構成比',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['ビール類', '果実酒(ワイン等)', '蒸留酒・他'],
    themeCategory: '農業・文化圏の地理',
    inferenceAxis: '栽培作物の気候適性・歴史的食文化・移民伝播',
    leadContext:
      'WHO等の統計をもとに、主要国の酒類消費量（純アルコール換算）に占める酒種別の構成比を比較した表である。',
    examPoint:
      'ワインが過半前後に達するのは地中海・西欧のブドウ栽培地域（フランス・イタリア）または欧州移民起源の新世界産地（アルゼンチン）。ドイツはホップ・ビール、ロシアなど冷涼高緯度は保存性の高い蒸留酒（ウォッカ等）、英国は輸入ワイン比率が高い。',
    rows: [
      { iso3: 'FRA', countryName: 'フランス', values: [23, 56, 21] },
      { iso3: 'ITA', countryName: 'イタリア', values: [34, 53, 13] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [53, 28, 19] },
      { iso3: 'GBR', countryName: 'イギリス', values: [36, 37, 27] },
      { iso3: 'RUS', countryName: 'ロシア', values: [41, 13, 46] },
      { iso3: 'ARG', countryName: 'アルゼンチン', values: [40, 44, 16] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [46, 18, 36] },
    ],
    cueByIso3: {
      FRA: '歴史的なブドウ栽培・醸造地域の中心であり、ワイン比率が過半（56%）を占める。',
      ITA: '地中海性気候のブドウ産地を背景にワイン比率が過半（53%）で、近年若年層のビール消費も加わる。',
      DEU: '冷涼な北部〜中部の大麦・ホップ栽培と伝統的な醸造文化を背景にビール類が過半（53%）を占める。',
      GBR: '国内ブドウ生産は少ないものの、歴史的な貿易関係と所得水準から輸入ワイン（37%）とビールが拮抗する。',
      RUS: '寒冷気候下で穀物・馬鈴薯等から造られる高アルコールの蒸留酒（ウォッカ等、46%）とビールの比率が高い。',
      ARG: 'イタリア・スペイン系移民文化とアンデス山麓（メンドーサ）のブドウ栽培により、南米ながらワイン比率（44%）が高い。',
      USA: '大麦・とうもろこし等の大規模農業を背景にビール（46%）とバーボン等の蒸留酒が多く、ワインは比較的限定的。',
    },
  },
  {
    id: 'unseen_food_loss_stage',
    title: '食料ロス・廃棄の発生段階別構成比（サプライチェーン別）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['生産・収穫後保管段階', '加工・卸売流通段階', '小売・外食・家庭消費段階'],
    themeCategory: '発展段階・流通インフラ',
    inferenceAxis: 'コールドチェーン整備度・低温貯蔵技術・消費段階廃棄',
    leadContext:
      '生産された食料が食用に回らず失われる割合を、サプライチェーンのどの段階で発生したかに区分した推計構成比である。',
    examPoint:
      '先進国（米国・日本・ドイツ）は冷蔵・冷凍輸送網（コールドチェーン）が発達しているため生産・保管ロスが約1割と小さく、賞味期限や食べ残し等「家庭・小売段階」が6割超。熱帯低中所得国（インド・ナイジェリア）は貯蔵・保冷設備の不足で「収穫後保管段階」が過半となる。',
    rows: [
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [12, 24, 64] },
      { iso3: 'JPN', countryName: '日本', values: [10, 27, 63] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [13, 26, 61] },
      { iso3: 'BRA', countryName: 'ブラジル', values: [34, 37, 29] },
      { iso3: 'CHN', countryName: '中国', values: [25, 32, 43] },
      { iso3: 'IND', countryName: 'インド', values: [51, 31, 18] },
      { iso3: 'NGA', countryName: 'ナイジェリア', values: [56, 29, 15] },
    ],
    cueByIso3: {
      USA: '高度な冷凍流通網が整備され生産側ロスが低い（12%）一方、大量消費と小売・外食廃棄（64%）が大きい。',
      JPN: '物流や品質管理が緻密で生産保管ロスが10%と極小だが、小売・家庭の期限切れや食べ残し（63%）が中心となる。',
      DEU: '先進的な農産・流通インフラにより初期ロスが抑えられる反面、最終消費・小売段階が6割超を占める。',
      BRA: '広大な内陸産地から輸出港・都市部への道路輸送距離が長く、保管・流通段階の合計が7割に達する。',
      CHN: '都市化とコールドチェーン投資が進みつつあり、生産流通ロスと都市部の外食・家庭廃棄が並立する中間型。',
      IND: '高温多湿な気候に対し、農村部の冷蔵施設や防湿倉庫が不足しているため、収穫後・保管段階だけで半数超を失う。',
      NGA: '熱帯気候下で電力・冷蔵貯蔵・舗装道路網が脆弱なため、収穫直後の保管・初期流通での腐敗損失が極めて高い。',
    },
  },
  {
    id: 'unseen_climate_appliances',
    title: '主要家庭設備の世帯保有率（冷暖房・冷蔵インフラ）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['冷房(エアコン)保有率', '冷蔵庫保有率', '室温暖房設備保有率'],
    themeCategory: '気候環境×経済水準',
    inferenceAxis: '年較差・夏の気温と湿度・世帯所得による普及差',
    leadContext:
      '各国の全世帯における家庭用エアコン、冷蔵庫、および固定暖房設備の普及率（保有割合）を比較した指標である。',
    examPoint:
      '冷蔵庫率（約99%）が高くても「冷房が低く暖房98%」なら冷涼高所得の西欧・北欧（ドイツ・ノルウェー）、「冷房86%で暖房が極小」なら常夏・高所得の赤道都市（シンガポール）、「冷房・冷蔵庫の両方が未普及」なら低中所得の熱帯・亜熱帯国（インド・インドネシア）と判断できる。',
    rows: [
      { iso3: 'JPN', countryName: '日本', values: [91, 99, 94] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [90, 99, 95] },
      { iso3: 'SGP', countryName: 'シンガポール', values: [86, 99, 5] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [14, 99, 98] },
      { iso3: 'NOR', countryName: 'ノルウェー', values: [9, 99, 99] },
      { iso3: 'IND', countryName: 'インド', values: [11, 39, 9] },
      { iso3: 'IDN', countryName: 'インドネシア', values: [17, 63, 5] },
    ],
    cueByIso3: {
      JPN: '夏は高温多湿、冬も寒冷で季節変化が大きいうえ所得水準が高く、冷房・冷蔵・暖房がいずれも9割を超える。',
      USA: '南部・内陸の酷暑と北部の厳冬を併せ持つ広大な高所得国で、全設備が9割超と極めて高い。',
      SGP: '高所得で冷蔵庫（99%）とエアコン（86%）は普及しているが、赤道直下の常夏気候のため室温暖房の需要がほぼない。',
      DEU: '高所得で冷蔵庫と暖房（98%）は完全に普及する一方、冷涼な西岸海洋性気候のため家庭用エアコン保有率は低い。',
      NOR: '高緯度で寒冷なため室温暖房設備（99%）が不可欠だが、夏も冷涼なため冷房専用エアコンの普及率は極めて低い。',
      IND: '高温の期間が長いにもかかわらず、中低所得水準や電力環境を背景に冷蔵庫（39%）やエアコン（11%）の普及が途上。',
      IDN: '赤道直下で暖房需要がほとんどなく、経済成長に伴い冷蔵庫（63%）は普及しつつあるがエアコン普及はなお限定的。',
    },
  },
  {
    id: 'unseen_mobile_leapfrog',
    title: '通信・決済インフラの普及構造（リープフロッグ指標）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['固定電話世帯普及率', 'モバイル決済・マネー利用率', 'クレジットカード保有率'],
    themeCategory: 'ICT・後発効果(リープフロッグ)',
    inferenceAxis: '固定通信・銀行口座の省略とモバイル網への直接跳躍',
    leadContext:
      '成人人口・世帯ベースで見た固定電話、モバイル端末による金融・電子決済（モバイルマネー等）、クレジットカードの普及指標である。',
    examPoint:
      '固定電話・クレカが極端に低い（5〜8%）のにモバイルマネー利用率が6〜7割に達するのは典型的な「リープフロッグ（カエル飛び）」現象のアフリカ・新興国（ケニア・ガーナ等）。逆にドイツ・日本は既存の固定網やカード残存率が高い。ノルウェーは銀行・クレカ網成熟の上で固定電話からの移行が完了している。',
    rows: [
      { iso3: 'KEN', countryName: 'ケニア', values: [5, 73, 7] },
      { iso3: 'GHA', countryName: 'ガーナ', values: [5, 60, 6] },
      { iso3: 'IND', countryName: 'インド', values: [5, 53, 8] },
      { iso3: 'CHN', countryName: '中国', values: [13, 83, 38] },
      { iso3: 'NOR', countryName: 'ノルウェー', values: [7, 76, 71] },
      { iso3: 'JPN', countryName: '日本', values: [38, 51, 70] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [46, 34, 57] },
    ],
    cueByIso3: {
      KEN: '有線電話や銀行・クレカ網が普及する段階を飛び越え、M-Pesa等の携帯電話送金が7割超に普及した典型例。',
      GHA: '固定電話やクレジットカード保有が一桁台のまま、モバイルマネーによる決済網が急速に広がったサハラ以南の事例。',
      IND: '固定電話網の普及は極めて低いが、統一決済規格（UPI）と安価なスマートフォンの普及により電子決済が急伸している。',
      CHN: 'クレジットカードが十分に広がる前にQRコード決済（アリペイ等）が一気に浸透し、8割超と極めて高い。',
      NOR: '北欧の高い銀行口座・クレカ保有率（71%）を基盤に社会全体のキャッシュレス化が進み、固定電話は廃止・縮小した。',
      JPN: '長年の有線網の蓄積から固定電話保有（38%）がなお一定数残り、クレジットカード保有（70%）も高い。',
      DEU: '有線通信インフラの整備歴史が長く固定電話維持率（46%）が最も高く、プライバシー重視・現金/デビット志向も見られる。',
    },
  },
  {
    id: 'unseen_vehicle_ownership',
    title: '世帯別の自家用移動手段（乗用車・二輪車・自転車）保有率',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['自家用乗用車保有世帯', '二輪車(バイク等)保有世帯', '自転車保有世帯'],
    themeCategory: '都市交通・所得・地形',
    inferenceAxis: '所得段階によるモータリゼーションと地形・道路幅員',
    leadContext:
      '主要国における一般世帯の乗用車、オートバイ・スクーター（二輪車）、および自転車の保有率を比較した調査データである。',
    examPoint:
      '二輪車が8割超に達するのは東南アジアのバイク社会（ベトナム・インドネシア・タイ）だが、所得が高い自動車生産ハブのタイは乗用車も約4割へ上昇。平坦な国土と専用レーン整備が進むオランダは高乗用車率（81%）と高自転車率（94%）が両立する。',
    rows: [
      { iso3: 'VNM', countryName: 'ベトナム', values: [9, 86, 64] },
      { iso3: 'IDN', countryName: 'インドネシア', values: [18, 84, 44] },
      { iso3: 'THA', countryName: 'タイ', values: [44, 83, 51] },
      { iso3: 'IND', countryName: 'インド', values: [11, 54, 68] },
      { iso3: 'NLD', countryName: 'オランダ', values: [81, 11, 94] },
      { iso3: 'JPN', countryName: '日本', values: [79, 18, 74] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [92, 7, 32] },
    ],
    cueByIso3: {
      VNM: '都市の細い路地や所得段階に適合し二輪車保有率（86%）が突出する一方、乗用車（9%）はまだ限られる。',
      IDN: 'ジャワ島などの大都市圏における慢性的な道路渋滞への対応から二輪車保有（84%）が極めて高い。',
      THA: '東南アジア最大の自動車集積地であり、バイク社会（83%）を維持しつつ乗用車普及率（44%）が大きく伸びている。',
      IND: '所得向上とともに二輪車が過半（54%）まで拡大しているが、農村〜都市庶民層を中心に自転車（68%）の役割も大きい。',
      NLD: '低平な国土（ポルダー等）と充実した自転車専用道を背景に自転車保有率が94%に達し、高所得ゆえ乗用車保有も8割を超える。',
      JPN: '駅までの近距離移動等で自転車（74%）が広く使われる一方、地方部を中心に自家用乗用車（79%）も普及している。',
      USA: '広大な郊外型都市構造と自動車社会により乗用車保有率が92%と極端に高く、二輪・実用自転車の比率は低い。',
    },
  },
  {
    id: 'unseen_protein_supply',
    title: '動物性たんぱく質供給量に占める供給源別の構成比',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['畜肉類(牛・豚・鶏等)', '魚介類', '乳製品・卵類'],
    themeCategory: '食文化・宗教・水産業',
    inferenceAxis: '宗教的食禁忌・島嶼水産業・酪農と肉畜牧畜の差異',
    leadContext:
      'FAO食料需給表等をもとに、各国民が摂取する動物性たんぱく質の内訳を3区分（割合）で示したものである。',
    examPoint:
      '肉類がわずか1割強で「乳・卵が76%」に偏るのはヒンドゥー教等の菜食文化と乳牛活用が根付くインド。島嶼国でムスリムも多いインドネシアは「魚介54%」、冷涼島国のアイスランド・日本は魚介3〜4割。草原牧畜国のアルゼンチンは肉類65%・魚介5%。',
    rows: [
      { iso3: 'IND', countryName: 'インド', values: [13, 11, 76] },
      { iso3: 'IDN', countryName: 'インドネシア', values: [28, 54, 18] },
      { iso3: 'ISL', countryName: 'アイスランド', values: [36, 38, 26] },
      { iso3: 'JPN', countryName: '日本', values: [43, 31, 26] },
      { iso3: 'ARG', countryName: 'アルゼンチン', values: [65, 5, 30] },
      { iso3: 'NLD', countryName: 'オランダ', values: [41, 9, 50] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [59, 9, 32] },
    ],
    cueByIso3: {
      IND: 'ヒンドゥー教などの文化的背景から肉類の消費が極端に少なく（13%）、牛乳・ギー・ヨーグルト等の乳製品（76%）が主源。',
      IDN: '広大な多島海（スンダ列島周辺）の漁業と豚肉忌避の文化背景が重なり、動物性たんぱくの過半（54%）を魚介類に依存する。',
      ISL: '寒暖流が交わる北大西洋の好漁場を背景に魚介類（38%）が肉類を上回り、酪農による乳製品も高い。',
      JPN: '食の欧米化により肉類（43%）が首位となったが、伝統的魚食文化を反映して魚介比率（31%）は欧米よりはるかに高い。',
      ARG: 'パンパの肥沃な牧草地を活かした企業的肉牛牧畜が盛んで、畜肉比率（65%）が突出して高く魚介消費は極小。',
      NLD: '低湿な国土での集約的酪農が発達し、チーズや牛乳等の乳卵製品がちょうど半数（50%）を占める。',
      USA: 'フィードロットによる安価な牛肉・鶏肉・豚肉の大量生産を反映し、畜肉が約6割（59%）に達する。',
    },
  },
  {
    id: 'unseen_disaster_type',
    title: '主要な自然災害タイプ別の被災・影響比重（近年の類型分布）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['地震・火山・津波', '風水害(熱帯低気圧・洪水)', '干ばつ・熱波・山火事'],
    themeCategory: '大地形と気候災害',
    inferenceAxis: 'プレート境界の有無×降水特性(デルタ洪水・乾燥熱波)',
    leadContext:
      '国際災害データベースの類型傾向をもとに、各国の災害影響（被災・被害事象の比重構成）を3分類した比較データである。',
    examPoint:
      'プレート境界（環太平洋造山帯）の日本・インドネシア・チリは地震火山が3〜5割を占めるが、チリは地中海性気候・乾燥帯による山火事・干ばつも36%。安定陸塊のオーストラリアは地震極小で山火事・熱波と洪水の二極、バングラデシュは低平デルタへのサイクロン・モンスーン洪水に特化（87%）。',
    rows: [
      { iso3: 'JPN', countryName: '日本', values: [34, 58, 8] },
      { iso3: 'IDN', countryName: 'インドネシア', values: [46, 47, 7] },
      { iso3: 'CHL', countryName: 'チリ', values: [52, 12, 36] },
      { iso3: 'BGD', countryName: 'バングラデシュ', values: [5, 87, 8] },
      { iso3: 'AUS', countryName: 'オーストラリア', values: [5, 40, 55] },
      { iso3: 'ETH', countryName: 'エチオピア', values: [6, 28, 66] },
      { iso3: 'ESP', countryName: 'スペイン', values: [5, 31, 64] },
    ],
    cueByIso3: {
      JPN: '4枚のプレート境界に位置し地震・津波リスク（34%）が大きい一方、台風や梅雨前線による風水害（58%）も頻発する。',
      IDN: '複数のプレートが収束する弧状列島で火山・地震（46%）と熱帯多雨による洪水（47%）がほぼ二分する。',
      CHL: 'ナスカプレートの沈み込みに伴う巨大地震・火山（52%）に加え、夏季乾燥（Cs）〜北部砂漠による山火事・干ばつ（36%）が多い。',
      BGD: '広大な低平三角州に位置し、ベンガル湾のサイクロン高潮とモンスーン河川氾濫による風水害（87%）が圧倒的比重を占める。',
      AUS: '安定陸塊に位置するため地震火山（5%）はほぼなく、エルニーニョ時の大干ばつ・森林火災（55%）と豪雨洪水が中心。',
      ETH: 'アフリカの角周辺の降水変動により大干ばつ被害（66%）が極めて深刻であり、近年は集中豪雨洪水も見られる。',
      ESP: 'アルプス・ヒマラヤ造山帯の端にあるが、近年はイベリア半島の内陸乾燥と夏季高温に伴う熱波・山火事（64%）が突出する。',
    },
  },
  {
    id: 'unseen_export_processing',
    title: '財の加工段階別 輸出額構成比（国際分業における立ち位置）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['一次産品(未加工資源・農林水)', '中間財(部品・素材・半製品)', '最終財(完成機械・衣料等)'],
    themeCategory: '国際分業・貿易構造',
    inferenceAxis: '資源供給 vs 部品生産拠点 vs 組み立て輸出拠点',
    leadContext:
      'UN Comtrade等の貿易分類に基づき、各国の商品輸出額を「原料・農産物」「部品・素材（中間財）」「完成品（最終財）」に分けた構成比である。',
    examPoint:
      '一次産品約7割は資源国（豪州・サウジ）。同じアジア工業国でも「中間財（半導体・素材）が約7割」ならファウンドリ集積の台湾、「部品を輸入して組み上げ最終消費財（衣料・スマホ）を6割超輸出」ならベトナム、「完成車・機械（最終財56%）＋精密部品」ならドイツ！',
    rows: [
      { iso3: 'AUS', countryName: 'オーストラリア', values: [68, 20, 12] },
      { iso3: 'SAU', countryName: 'サウジアラビア', values: [73, 21, 6] },
      { iso3: 'TWN', countryName: '台湾', values: [5, 68, 27] },
      { iso3: 'KOR', countryName: '韓国', values: [5, 58, 37] },
      { iso3: 'VNM', countryName: 'ベトナム', values: [14, 24, 62] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [7, 37, 56] },
      { iso3: 'JPN', countryName: '日本', values: [5, 51, 44] },
    ],
    cueByIso3: {
      AUS: '鉄鉱石・石炭・LNG・小麦・牛肉など未加工〜粗選鉱段階の一次産品（68%）が輸出の柱を担う。',
      SAU: '原油という一次産品（73%）を主力としつつ、近年は石油化学製品など素材・中間財（21%）の輸出も増えている。',
      TWN: '世界の半導体受託製造（ファウンドリ）や電子部品供給を担い、他国の最終組み立て工場へ送る中間財（68%）が突出。',
      KOR: '半導体メモリ・鉄鋼板・化学素材など中間財（58%）の比重が高い一方、自動車・造船・家電の最終財（37%）も強い。',
      VNM: '中国や韓国等から電子部品や織物を輸入し、労働集約的な最終組み立てを行って欧米へ輸出する最終財（62%）特化型。',
      DEU: '自動車や産業機械・精密医療機器など高付加価値な完成品（最終財56%）が最大の柱であり、欧州域内部品分業も厚い。',
      JPN: '完成自動車（最終財44%）と並行し、製造装置や高機能素材・半導体製造材料などコア中間財（51%）を国内外へ供給する。',
    },
  },
  {
    id: 'unseen_household_size',
    title: '世帯人員規模別の世帯数割合（家族構造と少子高齢化）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['単独世帯(1人)', '2〜3人世帯', '4人以上世帯'],
    themeCategory: '人口・社会構造',
    inferenceAxis: '高齢化・晩婚化・福祉制度 vs 多子・拡大家族文化',
    leadContext:
      '国勢調査等の家族統計から、全世帯に占める「一人暮らし（単独）」「少人数（2〜3人）」「大家族・多子（4人以上）」の割合を示したデータである。',
    examPoint:
      '単独世帯が過半（51%）に達するのは、若者の早期自立と高齢単身者が多い北欧の福祉国家（スウェーデン）。日本・ドイツは単独4割前後で2〜3人が最多層。逆に4人以上世帯が65%に達するのは多子または多世代同居が残るインド・ナイジェリア、中間がメキシコ。',
    rows: [
      { iso3: 'SWE', countryName: 'スウェーデン', values: [51, 35, 14] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [41, 44, 15] },
      { iso3: 'JPN', countryName: '日本', values: [38, 45, 17] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [29, 48, 23] },
      { iso3: 'MEX', countryName: 'メキシコ', values: [12, 41, 47] },
      { iso3: 'IND', countryName: 'インド', values: [6, 29, 65] },
      { iso3: 'NGA', countryName: 'ナイジェリア', values: [11, 24, 65] },
    ],
    cueByIso3: {
      SWE: '手厚い社会保障による若者の早期独立と高齢単身世帯の定着により、単独世帯比率が世界最高水準（51%）を示す。',
      DEU: '都市部単身世帯の増加と少子・晩婚化を背景に単独世帯が4割を超え、4人以上世帯は15%にとどまる。',
      JPN: '核家族化を超えて単独（38%）と夫婦のみ・2人世帯が急増し、3世代同居や多子世帯（17%）は大きく減少した。',
      USA: '欧米先進国の中では移民や比較的高い出生率を背景に4人以上世帯（23%）が日独よりやや多く残っている。',
      MEX: 'カトリック文化圏の親族紐帯と出生低下の過渡期にあり、少人数世帯と4人以上世帯（47%）が拮抗する。',
      IND: '近年出生率は低下中だが、農村部を中心に親・子・孫が同居する伝統的な拡大家族が多く、4人以上世帯が65%を占める。',
      NGA: '非常に高い合計特殊出生率に伴う子どもの多さから、4人以上世帯が65%と極めて大きい。',
    },
  },
  {
    id: 'unseen_metro_commute',
    title: '主要大都市圏における通勤・日常移動の交通手段分担率',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['鉄道・地下鉄', 'バス・路面電車', '自家用自動車等(他含む)'],
    themeCategory: '都市地理・交通インフラ',
    inferenceAxis: '都市密度・鉄道路線投資・BRTバス優先 vs スプロール車社会',
    leadContext:
      '各国の大都市圏を対象とした交通調査における、日常移動・通勤手段の分担率を比較した統計である。',
    examPoint:
      '高密度な鉄道・地下鉄網が過半（54%）を担うのは日本の大都市圏（東京圏等）、逆に鉄道わずか6%で車移動85%は低密度スプロール型のアメリカ。鉄道投資より専用レーンバス（BRT）の整備が先行したブラジル（クリチバ・サンパウロ等）はバス分担率が44%と際立つ。',
    rows: [
      { iso3: 'JPN', countryName: '日本', values: [54, 12, 34] },
      { iso3: 'GBR', countryName: 'イギリス', values: [41, 24, 35] },
      { iso3: 'CHN', countryName: '中国', values: [35, 29, 36] },
      { iso3: 'NLD', countryName: 'オランダ', values: [22, 18, 60] },
      { iso3: 'BRA', countryName: 'ブラジル', values: [14, 44, 42] },
      { iso3: 'CAN', countryName: 'カナダ', values: [12, 16, 72] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [6, 9, 85] },
    ],
    cueByIso3: {
      JPN: '大都市圏への超高密度集積と私鉄・地下鉄の乗り入れ網により、鉄道・地下鉄分担率が過半（54%）に達する。',
      GBR: 'ロンドンの地下鉄・近郊鉄道（41%）と発達したバス網・都心渋滞課金により、公共交通分担率が6割を超える。',
      CHN: '急成長する巨大都市で地下鉄網（35%）の急速整備と従来の路線バス（29%）が乗用車急増を抑えている。',
      NLD: '近距離は自転車中心、都市間は鉄道・トラム・乗用車が並存するコンパクトな欧州型交通体系を持つ（※他欄に自転車含む）。',
      BRA: '鉄道網建設に先行してクリチバ発祥などのBRT（基幹急行バスシステム）が多都市へ普及し、バス利用（44%）が非常に高い。',
      CAN: '大都市では地下鉄・郊外鉄道も存在するが、広大な国土と郊外住宅地の広がりから自動車依存（72%）が強い。',
      USA: '高速道路網と郊外スプロール型都市開発の進行により自動車依存度が85%に達し、鉄道利用はごく一部に限られる。',
    },
  },
  {
    id: 'unseen_water_withdrawal',
    title: '用途別の淡水取水量割合（農業・工業・生活用水）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['農業用水(灌漑等)', '工業用水(冷却・製造等)', '生活用水(都市水道)'],
    themeCategory: '水資源・農業と工業',
    inferenceAxis: '水田・乾燥帯灌漑の必要性 vs 天水農業と工業冷却水',
    leadContext:
      'FAO AQUASTAT の水資源利用統計に基づき、各国の淡水取水量のうちどの用途に使われているかを示した割合である。',
    examPoint:
      '発展途上・乾燥地域の灌漑（インド・ベトナム・エジプト）は農業用水が8〜9割。さらに「日本は先進国でありながら水田稲作のため農業用水が約67%」であるのに対し、畑作・酪農の天水農業が主流のドイツは農業わずか5%で工業冷却水（67%）が中心、英国は生活用水（74%）が突出する！',
    rows: [
      { iso3: 'IND', countryName: 'インド', values: [90, 5, 5] },
      { iso3: 'VNM', countryName: 'ベトナム', values: [88, 6, 6] },
      { iso3: 'EGY', countryName: 'エジプト', values: [79, 7, 14] },
      { iso3: 'JPN', countryName: '日本', values: [67, 14, 19] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [40, 45, 15] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [5, 67, 28] },
      { iso3: 'GBR', countryName: 'イギリス', values: [11, 15, 74] },
    ],
    cueByIso3: {
      IND: '乾燥期を含む多期作農業やパンジャブ・ガンジス川流域の広大な灌漑需要により、取水量の90%を農業が占める。',
      VNM: 'メコン川・紅河デルタにおける水田稲作の大規模灌漑が主体であり、工業化進行中の現在も農業用水が9割近い。',
      EGY: '砂漠気候下（Bw）でナイル川のアスワン・ハイ・ダム等からの大規模灌漑農業に全面依存するため農業が約8割を占める。',
      JPN: '先進工業国でありながら、水を張る水田稲作農業の伝統を反映して農業用水比率が67%と欧米より圧倒的に高い。',
      USA: '西部のセンターピボット灌漑（40%）と、東部・中西部における大規模工業・発電冷却水（45%）が拮抗する。',
      DEU: '混合農業・酪農が天水（自然降雨）で賄われるため農業用水はわずか5%で、重化学工業等の工業用水（67%）が中心。',
      GBR: '冷涼湿潤で天水牧畜中心のため農業取水が少なく、近年は石炭火力等の縮小もあって都市の生活水道用水（74%）が突出。',
    },
  },
  {
    id: 'unseen_plastic_waste',
    title: '廃プラスチックの処理方法別構成比',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['マテリアルリサイクル', '焼却熱回収(サーマル等)', '埋立・適正回収外'],
    themeCategory: '環境対策・資源循環',
    inferenceAxis: '国土面積・ゴミ焼却発電インフラ・環境リサイクル規制',
    leadContext:
      'OECD環境統計等をもとに、発生した廃プラスチックがどのような処理経路に向かっているかの構成比を示したデータである。',
    examPoint:
      '日本・ノルウェーは国土制約や分別体制から埋立が極めて少なく焼却熱回収（サーマルリサイクル）が約6割。ドイツは欧州のリサイクル規制によりマテリアル再生が約半数。広大な国土を持つ米国・豪州や処理網が発展途上のインドネシアは埋立・他が約8割と高い。',
    rows: [
      { iso3: 'JPN', countryName: '日本', values: [24, 61, 15] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [46, 49, 5] },
      { iso3: 'NOR', countryName: 'ノルウェー', values: [38, 56, 6] },
      { iso3: 'GBR', countryName: 'イギリス', values: [32, 47, 21] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [9, 13, 78] },
      { iso3: 'AUS', countryName: 'オーストラリア', values: [14, 7, 79] },
      { iso3: 'IDN', countryName: 'インドネシア', values: [12, 6, 82] },
    ],
    cueByIso3: {
      JPN: '徹底した自治体分別と焼却施設での熱回収・発電設備が普及し、サーマル回収（61%）が中心で埋立が少ない。',
      DEU: 'EU域内でも法規制とデポジット制が厳格で、マテリアルリサイクル比率（46%）が世界最高水準にある。',
      NOR: '地域熱供給と一体化した廃棄物発電網と高い再生率により、埋立比率を6%まで抑制している。',
      GBR: '再資源化と熱回収を進める一方、一部埋立処理（21%）がなお残存する中間的な欧州型を示す。',
      USA: '広大な国土により埋立処理コストが低く、焼却炉が少ないため約8割（78%）が埋立等に向かう。',
      AUS: '広大な乾燥内陸土地を背景に埋立比率（79%）が高く、焼却熱回収（7%）の比重は小さい。',
      IDN: '急速な消費拡大に対して焼却発電・高度な選別工場が未整備で、埋立や環境流出相当の区分（82%）が大半を占める。',
    },
  },
  {
    id: 'unseen_energy_enduse',
    title: '最終エネルギー消費の部門別構成比',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['産業部門(製造・素材)', '運輸部門(車・航空・鉄道)', '民生部門(家庭・商業業務)'],
    themeCategory: '産業構造と交通・気候',
    inferenceAxis: '世界の工場(素材重化学) vs 車社会・広大運輸 vs 高緯度暖房民生',
    leadContext:
      'IEAエネルギー統計に基づき、発電・製油後に実際に各部門で消費された最終エネルギーの部門別構成比を示したものである。',
    examPoint:
      '中国・韓国など素材重化学工業の集積国は「産業部門」が過半（53〜56%）。広大な国土を長距離トラック・乗用車で結ぶ米国・ブラジルは「運輸部門」が4割前後と高い。工業を国外へ移した寒冷都市型イギリス・ドイツは暖房等の「民生部門」が4割を超える。',
    rows: [
      { iso3: 'CHN', countryName: '中国', values: [56, 16, 28] },
      { iso3: 'KOR', countryName: '韓国', values: [53, 21, 26] },
      { iso3: 'JPN', countryName: '日本', values: [43, 24, 33] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [28, 39, 33] },
      { iso3: 'BRA', countryName: 'ブラジル', values: [36, 41, 23] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [32, 27, 41] },
      { iso3: 'GBR', countryName: 'イギリス', values: [21, 32, 47] },
    ],
    cueByIso3: {
      CHN: '世界の粗鋼・化学・セメント等の巨大生産拠点であるため、産業部門のエネルギー消費（56%）が突出している。',
      KOR: '半導体・造船・石油化学・鉄鋼などエネルギー多消費型の輸出製造業が国内に集積し、産業部門が過半を占める。',
      JPN: '製造業基盤（43%）を保ちつつ省エネが進み、高齢化・商業都市消費の民生部門（33%）とバランスを保つ。',
      USA: '巨大な自動車社会と航空・貨物輸送距離の長さから、先進国の中で運輸部門（39%）の割合が極めて高い。',
      BRA: '鉄道網が限られ国内長距離貨客輸送をトラック・バス道路網（およびエタノール車）に頼るため運輸部門（41%）が最大。',
      DEU: '冷涼な気候の暖房需要と商業サービス化により民生部門（41%）が最大となり、製造業も約3割を占める。',
      GBR: '脱工業化・金融サービス特化（産業21%）と冷涼高緯度の暖房需要により、民生部門（47%）が最大の割合を示す。',
    },
  },
  {
    id: 'unseen_tourism_season',
    title: '外国人旅行者の季節別（四半期別）到着割合',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['1〜3月', '4〜6月', '7〜9月', '10〜12月'],
    themeCategory: '気候季節と国際観光',
    inferenceAxis: '地中海性夏休み・高緯度白夜 vs 熱帯乾季・砂漠避暑 vs 南半球',
    leadContext:
      'UNWTO観光統計等に基づく、海外からの外国人訪問者数が1年のどの四半期に集中するかの季節配分（合計100%）である。',
    examPoint:
      '7〜9月に約半数が集中するのは地中海性気候の夏リゾート（ギリシャ）や白夜で過ごしやすい北欧（ノルウェー）。逆に酷暑の夏を避け、過ごしやすい10〜3月に集中するのが熱帯モンスーン乾季のタイや砂漠気候のUAE！南半球オーストラリアは夏1〜3月と10〜12月が高くなる。',
    rows: [
      { iso3: 'GRC', countryName: 'ギリシャ', values: [7, 26, 52, 15] },
      { iso3: 'NOR', countryName: 'ノルウェー', values: [13, 25, 48, 14] },
      { iso3: 'ESP', countryName: 'スペイン', values: [15, 27, 39, 19] },
      { iso3: 'CAN', countryName: 'カナダ', values: [14, 26, 40, 20] },
      { iso3: 'THA', countryName: 'タイ', values: [32, 20, 21, 27] },
      { iso3: 'ARE', countryName: 'アラブ首長国連邦', values: [31, 21, 16, 32] },
      { iso3: 'AUS', countryName: 'オーストラリア', values: [29, 20, 22, 29] },
    ],
    cueByIso3: {
      GRC: '地中海性気候の夏（7〜9月）にエーゲ海島嶼ビーチ客が半数超（52%）集中し、冬季1〜3月（7%）が極端に少ない。',
      NOR: '白夜とフィヨルド観光のベストシーズンである7〜9月（48%）に約半数が集中し、厳冬期1〜3月は限られる。',
      ESP: '夏の地中海需要（39%）に加え、カナリア諸島などの冬避寒客もあるため1〜3月も15%保たれている。',
      CAN: '厳冬期を避け夏季（7〜9月、40%）の自然公園・都市観光が中心となる北米高緯度型を示す。',
      THA: '熱帯モンスーン気候の乾季（11〜3月）に欧米・東アジアからの観光が集中し、雨季と重なる夏場より1〜3月（32%）が最大。',
      ARE: '7〜9月は日最高40℃超の過酷な砂漠暑熱となるため到着割合が最小（16%）に落ち込み、涼しい10〜3月に約6割超が集中する。',
      AUS: '南半球に位置するため、日本の冬にあたる現地真夏の1〜3月と10〜12月（計58%）の来訪割合が高い。',
    },
  },
  {
    id: 'unseen_patent_field',
    title: '国際特許出願の技術分野別構成比（ICT・機械・バイオ化学）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['ICT・半導体・電子', '自動車・一般精密機械', '医薬・バイオ・化学'],
    themeCategory: '先端技術・産業特化',
    inferenceAxis: '東アジア半導体集積 vs 日独機械自動車 vs 欧州製薬精密',
    leadContext:
      'WIPO（世界知的所有権機関）の国際特許出願（PCT）統計に基づく、主要国の技術分野別出願構成比である。',
    examPoint:
      'ICT・半導体電子が過半を占めるのは台湾・韓国。機械・自動車・産業ロボティクス比重が約5割前後と高いのがドイツ・日本。逆にICTより「医薬・バイオ・化学」が約半数に達するのが外資系メガファーマが集積するスイスやデンマーク。',
    rows: [
      { iso3: 'TWN', countryName: '台湾', values: [59, 27, 14] },
      { iso3: 'KOR', countryName: '韓国', values: [52, 28, 20] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [19, 56, 25] },
      { iso3: 'JPN', countryName: '日本', values: [35, 44, 21] },
      { iso3: 'CHE', countryName: 'スイス', values: [14, 34, 52] },
      { iso3: 'DNK', countryName: 'デンマーク', values: [18, 33, 49] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [41, 21, 38] },
    ],
    cueByIso3: {
      TWN: '半導体受託製造・電子設計が中核であり、ICT・電子分野（59%）が圧倒的シェアを持つ。',
      KOR: '大手総合電機・半導体メモリ・通信機器の強みから、ICT分野が過半（52%）を占める。',
      DEU: '自動車・工作機械・産業用メカトロニクスの世界的中核であり、機械分野（56%）が最大の柱。',
      JPN: '輸送用機器・工作機械（44%）を軸としつつ、電子部品・材料・精密（35%）の厚みを持つ。',
      CHE: 'バーゼル等を中心に世界的大手製薬企業が集積しており、医薬・バイオ・化学（52%）が過半を占める。',
      DNK: '糖尿病薬などバイオ医薬品や酵素化学の世界的大手を抱え、医薬・バイオ系（49%）の比重が極めて高い。',
      USA: 'シリコンバレー等のIT（41%）とボストン等のバイオ・創薬（38%）の2大先端分野で均衡している。',
    },
  },
  {
    id: 'unseen_freight_mode',
    title: '国内貨物輸送の輸送機関別分担率（トンキロベース）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['鉄道', '自動車(トラック)', '内航海運・内陸水運'],
    themeCategory: '国土形状と物流インフラ',
    inferenceAxis: '島国沿岸海運 vs 大河はしけ水運 vs 大陸横断バルク鉄道',
    leadContext:
      '国土交通省・Eurostat等の交通統計に基づく、各国国内の貨物輸送量（重量×距離＝トンキロ基準）の手段別シェアである。',
    examPoint:
      '四面環海で太平洋ベルトに重化学拠点が並ぶ日本は鉄道わずか5%・内航海運42%。ロッテルダム港とライン川河口を擁するオランダはトラックと「内陸水運（47%）」が二分！逆に広大な内陸資源輸送を担うロシア（76%）・カナダ（56%）は鉄道が過半を占める。',
    rows: [
      { iso3: 'JPN', countryName: '日本', values: [5, 53, 42] },
      { iso3: 'GBR', countryName: 'イギリス', values: [10, 74, 16] },
      { iso3: 'NLD', countryName: 'オランダ', values: [7, 46, 47] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [19, 71, 10] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [38, 45, 17] },
      { iso3: 'CAN', countryName: 'カナダ', values: [56, 32, 12] },
      { iso3: 'RUS', countryName: 'ロシア', values: [76, 16, 8] },
    ],
    cueByIso3: {
      JPN: '急峻な山地と長い海岸線を持ち、鉄鋼・石油・セメント等の大量輸送を内航海運（42%）が担う一方、貨物鉄道は5%と小さい。',
      GBR: '国土が比較的コンパクトで平坦であり、高速道路網による自動車トラック輸送（74%）が主力となっている。',
      NLD: 'ライン川・マース川デルタの国際河川はしけ輸送（内陸水運47%）がトラック輸送と並ぶ貨物輸送の大動脈である。',
      DEU: '欧州中央の陸路ハブとしてトラック輸送（71%）が多いほか、工業ベルトを結ぶ貨物鉄道（19%）やライン川水運も利用される。',
      USA: '大陸横断の長距離バルク貨物を民間貨物鉄道（38%）が担い、ミシシッピ川等の水運（17%）も併用される。',
      CAN: 'プレーリーの小麦や鉱物資源をロッキー山脈越しに積出港へ運ぶため、貨物鉄道分担率（56%）が過半を占める。',
      RUS: 'シベリア鉄道等の広大な内陸資源輸送網に依存しており、貨物鉄道が圧倒的比率（76%）を示す。',
    },
  },
  {
    id: 'unseen_household_fuel',
    title: '家庭での調理・日常暖房に用いるエネルギー源別構成比',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['電力', 'ガス・LPガス・灯油等化石系', '薪炭・農業残渣等バイオマス'],
    themeCategory: '生活インフラ・電化率',
    inferenceAxis: '水力/原発オール電化 vs ガス併用 vs 途上国非電化薪炭依存',
    leadContext:
      'IEA・WHOの家庭エネルギー統計をもとに、各国の家庭（調理や暖房など）で使われている最終熱源の割合を示したデータである。',
    examPoint:
      '水力発電が約9割を占めるノルウェーは家庭暖房・調理の81%が電力（オール電化）、原発電力比率の高いフランスも53%と電力が高い。対照的にサハラ以南のエチオピア・ナイジェリアは電力網・ガス供給が途上のため、薪・木炭などの固形バイオマスが7〜8割超を占める。',
    rows: [
      { iso3: 'NOR', countryName: 'ノルウェー', values: [81, 11, 8] },
      { iso3: 'FRA', countryName: 'フランス', values: [53, 35, 12] },
      { iso3: 'JPN', countryName: '日本', values: [47, 48, 5] },
      { iso3: 'IDN', countryName: 'インドネシア', values: [24, 54, 22] },
      { iso3: 'IND', countryName: 'インド', values: [15, 43, 42] },
      { iso3: 'NGA', countryName: 'ナイジェリア', values: [11, 21, 68] },
      { iso3: 'ETH', countryName: 'エチオピア', values: [7, 8, 85] },
    ],
    cueByIso3: {
      NOR: '豊富な水力発電による安価・安定した電力を背景に、寒冷地でありながら家庭エネルギーの81%を電気が担う。',
      FRA: '原子力発電を軸とする電力網により電気暖房・IH調理が広く普及し、電力シェアが過半（53%）を超える。',
      JPN: '都市ガス・LPガス（48%）と電力（47%）が家庭エネルギーをほぼ二分しており、薪炭利用はほぼ消滅している。',
      IDN: '政府主導の灯油からLPガスボンベへの転換でガス系（54%）が過半を占める一方、離島・農村の薪利用（22%）も残る。',
      IND: '都市部や補助政策でLPガス（43%）が急拡大したが、広大な農村部では依然として薪や乾燥牛糞（42%）が大きな役割を持つ。',
      NGA: '送電網の不安定さと所得制約により、家庭調理の約7割を薪や木炭などの固形バイオマスが占めている。',
      ETH: '森林・農村部を中心に電化・近代燃料へのアクセスが限られ、85%を薪炭・植物残渣等に依存している。',
    },
  },
  {
    id: 'unseen_crop_use',
    title: '国内で消費される主要穀物の用途別仕向け割合',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['人間の直接食用', '家畜用飼料', 'バイオ燃料・工業加工他'],
    themeCategory: '食料消費・肉食化と燃料政策',
    inferenceAxis: '穀物直接主食 vs 畜産飼料化 vs バイオエタノール増産',
    leadContext:
      'FAO食料需給表等をもとに、各国内で消費・加工される主要穀物総量（とうもろこし・小麦・米など計）の用途別配分を示したものである。',
    examPoint:
      '稲作主体の東南・南アジア（インド81%・インドネシア74%）は大部分を直接人が食べる。所得上昇・肉食化が進む中国・ドイツは家畜飼料用が半分〜6割超。世界最大のバイオエタノール生産国アメリカは飼料43%に加えてエタノール等の工業燃料用が45%に達する！',
    rows: [
      { iso3: 'IND', countryName: 'インド', values: [81, 11, 8] },
      { iso3: 'IDN', countryName: 'インドネシア', values: [74, 17, 9] },
      { iso3: 'CHN', countryName: '中国', values: [40, 47, 13] },
      { iso3: 'JPN', countryName: '日本', values: [38, 49, 13] },
      { iso3: 'DEU', countryName: 'ドイツ', values: [23, 61, 16] },
      { iso3: 'BRA', countryName: 'ブラジル', values: [19, 54, 27] },
      { iso3: 'USA', countryName: 'アメリカ合衆国', values: [12, 43, 45] },
    ],
    cueByIso3: {
      IND: '植物性主食中心（肉食率が低い）のため、穀物の81%が人間の直接食用に充てられる。',
      IDN: '主食である米中心の食生活により、直接食用が74%を占め家畜飼料比率は小さい。',
      CHN: '食生活の肉類シフト（豚肉消費世界最大）に伴い、輸入大豆・とうもろこし等を含め飼料用（47%）が食用を上回る。',
      JPN: '米・小麦の食用（38%）以上に、輸入とうもろこしを中心とする畜産向け飼料（49%）の比重が大きい。',
      DEU: 'パン用小麦等の直接食用（23%）を大幅に上回り、乳牛・豚向けの濃厚飼料（61%）が中心となる。',
      BRA: '輸出向け牛肉・鶏肉の飼料（54%）に加え、穀物やサトウキビ由来エタノール関連の工業向け（27%）も高い。',
      USA: 'とうもろこしの約4割がバイオエタノール原料となるため工業他（45%）が極めて高く、直接食用はわずか12%。',
    },
  },
  {
    id: 'unseen_external_income',
    title: '主要な対外外貨獲得源の相対構成（観光・送金・鉱物燃料）',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['国際観光収入シェア', '海外出稼ぎ等個人送金シェア', '原油・天然ガス・鉱物資源輸出シェア'],
    themeCategory: '外貨獲得構造・労働移動・資源',
    inferenceAxis: '観光立国 vs 出稼ぎ労働者送金依存 vs 鉱物燃料産出国',
    leadContext:
      '世界銀行・UNCTAD統計をもとに、「観光収入」「個人送金受取」「燃料・鉱物輸出」の3つの外貨獲得チャネルの合計に占める構成比を算出したものである。',
    examPoint:
      '産油・資源国のサウジアラビア（90%）やオーストラリア（79%）は資源輸出特化。OFWなど海外出稼ぎ労働者が多いフィリピン（68%）やメキシコ（44%）は個人送金が突出。欧州最大級の観光立国スペイン（71%）やアジア観光ハブのタイ（62%）は国際観光収入が圧倒的。',
    rows: [
      { iso3: 'SAU', countryName: 'サウジアラビア', values: [6, 4, 90] },
      { iso3: 'AUS', countryName: 'オーストラリア', values: [16, 5, 79] },
      { iso3: 'PHL', countryName: 'フィリピン', values: [18, 68, 14] },
      { iso3: 'EGY', countryName: 'エジプト', values: [30, 52, 18] },
      { iso3: 'MEX', countryName: 'メキシコ', values: [25, 44, 31] },
      { iso3: 'ESP', countryName: 'スペイン', values: [71, 13, 16] },
      { iso3: 'THA', countryName: 'タイ', values: [62, 19, 19] },
    ],
    cueByIso3: {
      SAU: '近年観光開放を進めるものの、外貨収入の約9割を原油・石油化学関連の燃料輸出が占めている。',
      AUS: '鉄鉱石・石炭・LNG・金など鉱物エネルギー資源輸出（79%）が対外収入の中核をなす。',
      PHL: '中東や北米など海外で働く労働者（OFW）からの個人送金（68%）が外貨獲得の最大の柱となっている。',
      EGY: '湾岸産油国等への出稼ぎ送金（52%）が最大源であり、遺跡・紅海観光（30%）と天然ガス・原油輸出が続く。',
      MEX: '米国在住者からの家族送金（44%）が非常に大きく、米墨国境の観光収入と原油・銀輸出が並ぶ。',
      ESP: '年間8,000万人超が訪れる世界屈指の観光大国であり、国際観光収入（71%）が突出している。',
      THA: '東南アジア最大のインバウンド観光拠点（62%）であり、鉱物輸出・送金の比重は比較的抑えられている。',
    },
  },
];

export interface ChoroplethIndicatorSpec {
  id: string;
  label: string;
  explanation: string;
  excludeIso3?: string[];
  extractValue: (c: CountryData) => number | null;
}

/**
 * 共通テスト実戦用の「単色濃淡・低位〜高位」4段階パレットおよび共通凡例（単位・数値非表示）
 */
export const CHOROPLETH_SHARED_PALETTE: [string, string, string, string] = [
  '#e2e8f0',
  '#93c5fd',
  '#2563eb',
  '#1e3a8a',
];

export const CHOROPLETH_SHARED_LEGEND: { color: string; label: string }[] = [
  { color: '#e2e8f0', label: '低位' },
  { color: '#93c5fd', label: '中低位' },
  { color: '#2563eb', label: '中高位' },
  { color: '#1e3a8a', label: '高位' },
];

/**
 * 実データ値の四分位点（25%, 50%, 75%）を算出し、均等な「低位〜高位」階級色マップを返す
 */
export function buildQuartileFillMap(
  countries: CountryData[],
  spec: ChoroplethIndicatorSpec,
): Record<string, string> {
  const excl = new Set(spec.excludeIso3 ?? []);
  const pairs: { iso3: string; val: number }[] = [];
  for (const c of countries) {
    if (excl.has(c.iso3)) continue;
    const val = spec.extractValue(c);
    if (val != null && Number.isFinite(val)) {
      pairs.push({ iso3: c.iso3, val });
    }
  }
  if (pairs.length < 8) return {};
  const sorted = [...pairs].sort((a, b) => a.val - b.val);
  const q1 = sorted[Math.floor(sorted.length * 0.25)].val;
  const q2 = sorted[Math.floor(sorted.length * 0.5)].val;
  const q3 = sorted[Math.floor(sorted.length * 0.75)].val;

  const map: Record<string, string> = {};
  for (const { iso3, val } of pairs) {
    const tier = val <= q1 ? 0 : val <= q2 ? 1 : val <= q3 ? 2 : 3;
    map[iso3] = CHOROPLETH_SHARED_PALETTE[tier];
  }
  return map;
}

/**
 * ミニ世界地図 SVG で階級区分図（3枚比較／単図）を出題するための実データ直結9指標
 */
export const CHOROPLETH_MAP_INDICATORS: ChoroplethIndicatorSpec[] = [
  {
    id: 'choro_gdp_per_capita',
    label: '1人当たりGDP',
    explanation:
      '北米・西欧・北欧・日本・オーストラリア・湾岸産油国が「高位（濃青）」となり、サハラ以南のアフリカや南アジアが「低位（薄灰）」となる分布が「1人当たりGDP」である。',
    extractValue: (c) => c.stats?.gdpPerCapitaUsd ?? null,
  },
  {
    id: 'choro_fertility_rate',
    label: '合計特殊出生率',
    explanation:
      'サハラ以南のアフリカが極めて濃い「高位」に集中し、東アジア・欧州・ロシアなどが最も薄い「低位」になる（1人当たりGDPと概ね逆相関）のが「合計特殊出生率」である。',
    extractValue: (c) => c.stats?.fertilityRate ?? null,
  },
  {
    id: 'choro_primary_sector',
    label: '第1次産業就業者割合',
    explanation:
      'サハラ以南アフリカ・南アジア・東南アジアの一部が高位となり、北米・西欧・日本・豪州など先進国が最も低い「低位」となるのが「第1次産業就業者割合」である。',
    extractValue: (c) => c.stats?.sectorShare?.primaryPct ?? null,
  },
  {
    id: 'choro_secondary_sector',
    label: '第2次産業就業者割合',
    explanation:
      '中国・ベトナム・東欧（チェコ・ポーランド等）・ドイツなど製造業・建設業の集積地域が「高位〜中高位」となり、脱工業化が進んだ一部サービス中心国や未工業化地域が低位寄りとなるのが「第2次産業就業者割合」である。',
    extractValue: (c) => c.stats?.sectorShare?.secondaryPct ?? null,
  },
  {
    id: 'choro_tertiary_sector',
    label: '第3次産業就業者割合',
    explanation:
      '西欧・北欧・北米・日本・豪州のほか、都市化の進んだラテンアメリカ諸国や産油都市国家で「高位〜中高位」となるのが「第3次産業就業者割合」である。',
    extractValue: (c) => c.stats?.sectorShare?.tertiaryPct ?? null,
  },
  {
    id: 'choro_urban_rate',
    label: '都市人口率',
    explanation:
      '欧米・日本・豪州に加えて南米諸国（ブラジル・アルゼンチン・チリ等）が高い階級に入り、サハラ以南アフリカや南アジアが低位となる特徴は「都市人口率」である。',
    excludeIso3: ['NPL'],
    extractValue: (c) => c.stats?.urbanPopRatePct ?? null,
  },
  {
    id: 'choro_precip',
    label: '年平均降水量',
    explanation:
      '東南アジア・アマゾン流域・中部アフリカなど赤道〜モンスーン地域が「高位」となり、北アフリカ〜西アジア・中央アジア・豪州内陸の乾燥帯が「低位」となるのが「年平均降水量」である。',
    extractValue: (c) => c.thematic?.annualPrecipMm ?? null,
  },
  {
    id: 'choro_elevation',
    label: '国の平均標高',
    explanation:
      'ヒマラヤ〜チベット（中国・ネパール）やアンデス山脈（ボリビア・ペルー）、スイス、エチオピア、イラン・トルコなどの山岳・高原国家が「高位」となり、低平国が低位となるのが「国の平均標高」である。',
    extractValue: (c) => c.thematic?.meanElevationM ?? null,
  },
  {
    id: 'choro_pop_density',
    label: '人口密度',
    explanation:
      'バングラデシュ・インド・日本・韓国・西欧（オランダ等）・都市国家が「高位」となる一方、ロシア・カナダ・オーストラリア・モンゴル・ブラジル等の広大な国土を持つ国が「低位」となるのが「人口密度」である。',
    extractValue: (c) => c.stats?.populationDensity ?? null,
  },
  {
    id: 'choro_age60_plus',
    label: '60歳以上人口割合',
    explanation:
      '日本・イタリア・ドイツ・北欧・東欧が「高位（超高齢）」となり、サハラ以南アフリカや南アジア・西アジア若手国が「低位」となるのが「60歳以上人口割合」である。',
    extractValue: (c) => {
      const bins = c.stats?.agePyramid;
      if (!bins || bins.length === 0) return null;
      const sum = bins
        .filter((b) => b.ageGroup.startsWith('6') || b.ageGroup.startsWith('7') || b.ageGroup.startsWith('8'))
        .reduce((acc, b) => acc + b.malePct + b.femalePct, 0);
      return sum > 0 ? Number(sum.toFixed(1)) : null;
    },
  },
  {
    id: 'choro_youth_pct',
    label: '若年層（0〜19歳）人口割合',
    explanation:
      '高い合計特殊出生率が続くサハラ以南アフリカ（4〜5割超）が「高位」に集中し、東アジア（日本・韓国・中国）や欧州が「低位」となるのが「若年層（0〜19歳）人口割合」である。',
    extractValue: (c) => {
      const bins = c.stats?.agePyramid;
      if (!bins || bins.length === 0) return null;
      const sum = bins
        .filter((b) => b.ageGroup === '0-9' || b.ageGroup === '10-19')
        .reduce((acc, b) => acc + b.malePct + b.femalePct, 0);
      return sum > 0 ? Number(sum.toFixed(1)) : null;
    },
  },
  {
    id: 'choro_female_labor',
    label: '15歳以上女性労働力率',
    explanation:
      '北欧・西欧・東アジア・北米・東南アジアやサハラ以南アフリカ農業国で「高位〜中高位」となる一方、西アジア・北アフリカ（イスラム圏の一部）やインドなどで相対的に「低位」となるのが「15歳以上女性労働力率」である。',
    extractValue: (c) => c.stats?.femaleLaborPct ?? null,
  },
  {
    id: 'choro_remittance',
    label: '海外からの個人送金受取（対GDP比）',
    explanation:
      'タジキスタン・ネパール・フィリピン・メキシコ周辺・エジプト・モロッコ・バングラデシュなど海外出稼ぎ労働者を多く送り出す国々が「高位」となるのが「国外からの個人送金受取（対GDP比）」である。',
    extractValue: (c) => c.stats?.remittanceGdpPct ?? null,
  },
  {
    id: 'choro_gdp_total',
    label: '名目GDP総額（国の経済規模）',
    explanation:
      'アメリカ・中国・ドイツ・日本・インド・イギリス・フランス・ブラジル・カナダ・韓国など経済規模・人口・工業力の大きい大国が「高位」となるのが「名目GDP総額」である（1人当たり水準とは異なる）。',
    extractValue: (c) => c.stats?.gdpBillionUsd ?? null,
  },
];

export interface SubnationalStatRow {
  zoneId: string;
  values: number[];
}

export interface SubnationalStatMatrix {
  iso3: string;
  title: string;
  unitNote: string;
  colLabels: string[];
  rows: SubnationalStatRow[];
  examPoint: string;
}

/**
 * 世界12カ国の実在国内地域ゾーン（countries_v1.json subnational.zones[].id）に対応した
 * 地域別統計データセット（地図上の記号 A〜C と 統計表 ア〜ウ を対応させる推論問題用）
 */
export const SUBNATIONAL_STAT_MATRICES: SubnationalStatMatrix[] = [
  {
    iso3: 'USA',
    title: 'アメリカ合衆国の地域別経済・気候指標',
    unitNote: '人口密度(人/km²)・1人GRDP指数・年降水量(mm)・1月平均気温(℃)',
    colLabels: ['人口密度(人/km²)', '1人GRDP指数(全国=100)', '年降水量(mm)', '1月気温(℃)'],
    rows: [
      { zoneId: 'usa_northeast_rust', values: [145, 118, 1080, -3.0] },
      { zoneId: 'usa_corn_wheat', values: [28, 94, 860, -5.5] },
      { zoneId: 'usa_great_plains_west', values: [7, 92, 340, -2.0] },
      { zoneId: 'usa_south_sunbelt', values: [48, 91, 1250, 9.5] },
      { zoneId: 'usa_pacific_coast', values: [54, 124, 620, 10.5] },
    ],
    examPoint:
      '北東部は人口密度突出・冬寒冷、西経100度以西は年降水量500mm未満・極低密度、南部サンベルトは温暖多雨、西海岸は温暖かつIT集積で1人GRDP指数最高、中央平原は冬最寒の穀倉地帯。',
  },
  {
    iso3: 'CHN',
    title: '中国の地域別経済・自然指標',
    unitNote: '人口密度(人/km²)・1人GRDP指数・年降水量(mm)・第1次産業割合(%)',
    colLabels: ['人口密度(人/km²)', '1人GRDP指数(全国=100)', '年降水量(mm)', '第1次産業(%)'],
    rows: [
      { zoneId: 'chn_northeast', values: [124, 76, 610, 26] },
      { zoneId: 'chn_north_plain', values: [520, 112, 580, 16] },
      { zoneId: 'chn_yangtze', values: [460, 125, 1280, 15] },
      { zoneId: 'chn_pearl_south', values: [410, 121, 1720, 14] },
      { zoneId: 'chn_west_frontier', values: [18, 72, 210, 34] },
    ],
    examPoint:
      '西北内陸は極低人口密度（18人）かつ少雨（210mm）・1次割合高、華北は高密度（520人）かつ年降水800mm未満（畑作中心）、長江デルタと珠江デルタは高GRDPかつ1200mm超（さらに南の珠江は1700mm超）、東北は重工業再編で低GRDP帯。',
  },
  {
    iso3: 'BRA',
    title: 'ブラジルの地域別人口・所得・降水指標',
    unitNote: '人口密度(人/km²)・年降水量(mm)・1人GRDP指数・穀物/大豆面積割合(%)',
    colLabels: ['人口密度(人/km²)', '年降水量(mm)', '1人GRDP指数(全国=100)', '大豆・穀物割合(%)'],
    rows: [
      { zoneId: 'bra_amazon', values: [5, 2300, 68, 6] },
      { zoneId: 'bra_nordeste', values: [37, 790, 52, 8] },
      { zoneId: 'bra_cerrado', values: [10, 1480, 118, 48] },
      { zoneId: 'bra_southeast_south', values: [77, 1380, 126, 38] },
    ],
    examPoint:
      '北部アマゾンは密度5人かつ降水2300mm、北東部ノルデステは1人所得最低（52）かつ半乾燥セルタンを含み降水少なめ（790mm）、中西部カンポ・セラードは低密度（10人）ながら企業的農業で大農産シェア48%＆高GRDP、南東部・南部は密度・所得とも最高。',
  },
  {
    iso3: 'IND',
    title: 'インドの地域別降水・経済・IT指標',
    unitNote: '年降水量(mm)・1人GRDP指数・ITサービス輸出指数・人口密度(人/km²)',
    colLabels: ['年降水量(mm)', '1人GRDP指数(全国=100)', 'IT・先端指数', '人口密度(人/km²)'],
    rows: [
      { zoneId: 'ind_north_west_punjab', values: [640, 118, 45, 580] },
      { zoneId: 'ind_east_ganges_assam', values: [1650, 58, 16, 980] },
      { zoneId: 'ind_west_deccan', values: [880, 128, 76, 365] },
      { zoneId: 'ind_south_it', values: [1180, 134, 96, 420] },
    ],
    examPoint:
      '南インド（ベンガルール・チェンナイ）はIT輸出指数突出＆高1人GRDP、東部ガンジス下流は多雨（1650mm）かつ人口稠密（980人）だが所得は低位、北西部パンジャーブは相対的少雨（640mm）の小麦・首都圏域。',
  },
  {
    iso3: 'ITA',
    title: 'イタリアの地域別経済・気候指標（南北格差）',
    unitNote: '1人GRDP指数・失業率(%)・年降水量(mm)・第3次産業割合(%)',
    colLabels: ['1人GRDP指数(全国=100)', '失業率(%)', '年降水量(mm)', '第1次産業割合(%)'],
    rows: [
      { zoneId: 'ita_triangle', values: [128, 6.2, 980, 4] },
      { zoneId: 'ita_third_italy', values: [114, 4.8, 780, 5] },
      { zoneId: 'ita_mezzogiorno', values: [65, 16.0, 520, 9] },
    ],
    examPoint:
      '北西部（工業三角地帯）は1人GRDP最高（128）でアルプス南麓の影響から降水量も最多。第三のイタリアは中小企業集積により失業率が最も低い（4.8%）。南部メッツォジョルノは1人GRDPが北部の約半分・高失業・高農業比率。',
  },
  {
    iso3: 'DEU',
    title: 'ドイツの地域別社会・経済指標',
    unitNote: '人口密度(人/km²)・1人GRDP指数・失業率(%)',
    colLabels: ['人口密度(人/km²)', '1人GRDP指数(全国=100)', '失業率(%)'],
    rows: [
      { zoneId: 'deu_north', values: [185, 98, 6.4] },
      { zoneId: 'deu_west_ruhr', values: [525, 104, 7.1] },
      { zoneId: 'deu_south_bavaria', values: [205, 118, 3.8] },
      { zoneId: 'deu_east_former_gdr', values: [115, 76, 8.4] },
    ],
    examPoint:
      '中西部ルール周辺は人口密度（525人）が突出。南部バイエルン等は先端・自動車産業で1人GRDP最高（118）＆最低失業率（3.8%）。旧東ドイツはなお人口密度最小（115人）・1人GRDP最低（76）・高失業（8.4%）。',
  },
  {
    iso3: 'AUS',
    title: 'オーストラリアの地域別人口・資源経済指標',
    unitNote: '全国人口シェア(%)・1人GRDP指数・年降水量(mm)',
    colLabels: ['全国人口シェア(%)', '1人GRDP指数(全国=100)', '年降水量(mm)'],
    rows: [
      { zoneId: 'aus_east_coast_qld_nsw', values: [78, 101, 1150] },
      { zoneId: 'aus_interior_basin', values: [11, 88, 280] },
      { zoneId: 'aus_west_pilbara_perth', values: [11, 135, 520] },
    ],
    examPoint:
      'シドニー・メルボルン・ブリスベンを擁する東部・南東部に全人口の約8割が集中し降水も多い。西オーストラリアは人口シェア約1割ながらピルバラ鉄鉱石・LNG資源により1人当たりGRDPが135と突出。内陸は極少雨（280mm）。',
  },
  {
    iso3: 'FRA',
    title: 'フランスの地域別都市・気候指標',
    unitNote: '人口密度(人/km²)・1人GRDP指数・年降水量(mm)・7月平均気温(℃)',
    colLabels: ['人口密度(人/km²)', '1人GRDP指数(全国=100)', '年降水量(mm)', '7月平均気温(℃)'],
    rows: [
      { zoneId: 'fra_paris_basin', values: [320, 136, 640, 20] },
      { zoneId: 'fra_west_brittany', values: [98, 86, 940, 18] },
      { zoneId: 'fra_south_toulouse_med', values: [105, 91, 620, 24] },
    ],
    examPoint:
      '一極集中型のパリ盆地は人口密度・1人GRDPが圧倒的最高。大西洋岸ブルターニュ周辺は偏西風を直接受ける西岸海洋性で多雨（940mm）・夏冷涼（18℃）。南部・地中海岸は夏高温（24℃）。',
  },
  {
    iso3: 'RUS',
    title: 'ロシアの地域別人口・気候・資源指標',
    unitNote: '全国人口シェア(%)・気温年較差(℃)・原油/天然ガス生産シェア(%)',
    colLabels: ['全国人口シェア(%)', '気温年較差(℃)', '原油・ガス生産シェア(%)'],
    rows: [
      { zoneId: 'rus_european_moscow_south', values: [72, 27, 22] },
      { zoneId: 'rus_west_siberia_ural', values: [16, 38, 66] },
      { zoneId: 'rus_east_siberia_fareast', values: [12, 46, 12] },
    ],
    examPoint:
      '欧州ロシアに総人口の約7割が集中し年較差が最も小さい。ウラル〜西シベリア低地はロシア最大の原油・天然ガス産出コア（66%）。東シベリア・極東は内陸極寒の大陸性気候で気温年較差が45℃超に達する。',
  },
  {
    iso3: 'NGA',
    title: 'ナイジェリアの地域別自然・社会・経済指標',
    unitNote: '年降水量(mm)・イスラム教徒割合(%)・1人GRDP指数',
    colLabels: ['年降水量(mm)', 'イスラム教徒割合(%)', '1人GRDP指数(全国=100)'],
    rows: [
      { zoneId: 'nga_north_sahel', values: [580, 86, 54] },
      { zoneId: 'nga_southwest_lagos', values: [1480, 45, 138] },
      { zoneId: 'nga_niger_delta', values: [2450, 6, 112] },
    ],
    examPoint:
      '北部サヘル帯は少雨（580mm）・イスラム教徒優位（86%）・低所得。南西部（ラゴス等）は商業金融により1人GRDP最高（138）でキリスト・イスラム混在。南東部ニジェールデルタは熱帯多雨（2450mm）でキリスト教主体・油田地域。',
  },
  {
    iso3: 'MEX',
    title: 'メキシコの地域別経済・人口・気候指標',
    unitNote: '人口密度(人/km²)・年降水量(mm)・製造業割合(%)・1人GRDP指数',
    colLabels: ['人口密度(人/km²)', '年降水量(mm)', '製造業割合(%)', '1人GRDP指数'],
    rows: [
      { zoneId: 'mex_north_maquiladora', values: [32, 350, 41, 118] },
      { zoneId: 'mex_central_highland', values: [240, 780, 29, 112] },
      { zoneId: 'mex_south_yucatan', values: [58, 1680, 14, 72] },
    ],
    examPoint:
      '北部国境帯は乾燥（350mm）・低密度だがマキラドーラにより製造業割合が最高（41%）。中央高原は首都圏を含み人口密度突出（240人）。南部・ユカタンは多雨（1680mm）ながら工業化が遅れ低1人GRDP。',
  },
  {
    iso3: 'ESP',
    title: 'スペインの地域別気候・産業指標',
    unitNote: '年降水量(mm)・7月平均気温(℃)・第2次産業割合(%)・1人GRDP指数',
    colLabels: ['年降水量(mm)', '7月気温(℃)', '第2次産業(%)', '1人GRDP指数'],
    rows: [
      { zoneId: 'esp_north_basque_galicia', values: [1180, 20, 24, 104] },
      { zoneId: 'esp_meseta_catalonia', values: [480, 25, 25, 112] },
      { zoneId: 'esp_med_andalusia', values: [420, 28, 12, 78] },
    ],
    examPoint:
      '北部大西洋岸（バスク等）は偏西風を受けスペイン国内で突出して多雨（1180mm）・夏冷涼。中央メセタ〜カタルーニャはマドリード・バルセロナを擁し1人GRDP最高。南部アンダルシア等は夏高温乾燥・農業観光中心で2次産業低い。',
  },
  {
    iso3: 'CAN',
    title: 'カナダの地域別気候・人口・産業指標',
    unitNote: '人口割合(%)・1月気温(℃)・第1次/資源輸出指数・年降水量(mm)',
    colLabels: ['全国人口シェア(%)', '1月平均気温(℃)', '年降水量(mm)', '資源・穀物輸出比重(%)'],
    rows: [
      { zoneId: 'can_prairie', values: [19, -15, 420, 74] },
      { zoneId: 'can_central_stlawrence', values: [62, -9, 980, 24] },
      { zoneId: 'can_bc_pacific', values: [14, 4, 1450, 48] },
    ],
    examPoint:
      '五大湖〜セントローレンス（オンタリオ・ケベック）に人口約6割と製造商業が集積。プレーリー3州は冬極寒(-15℃)・少雨(420mm)の小麦＆オイルサンド資源地帯。太平洋岸(バンクーバー)は暖流と偏西風で冬も温暖(4℃)で多雨。',
  },
  {
    iso3: 'ARG',
    title: 'アルゼンチンの地域別気候・農業・人口指標',
    unitNote: '全国人口シェア(%)・年降水量(mm)・7月(冬)気温(℃)',
    colLabels: ['全国人口シェア(%)', '年降水量(mm)', '7月平均気温(℃)'],
    rows: [
      { zoneId: 'arg_humid_pampa', values: [68, 980, 11] },
      { zoneId: 'arg_west_andes_mendoza', values: [16, 220, 8] },
      { zoneId: 'arg_patagonia', values: [6, 190, 2] },
    ],
    examPoint:
      '湿潤パンパ（ブエノスアイレス周辺）は年降水1000mm前後・肥沃草原に人口約7割が集中。西部アンデス山麓は雨蔭少雨（220mm）ながら雪解け水灌漑のブドウ・ワイン産地。南部パタゴニアは偏西風の雨蔭砂漠＆寒冷（2℃）の羊放牧卓状台地。',
  },
  {
    iso3: 'GBR',
    title: 'イギリスの地域別経済・エネルギー・気候指標',
    unitNote: '1人GRDP指数・年降水量(mm)・第3次/金融サービス(%)',
    colLabels: ['1人GRDP指数(全国=100)', '年降水量(mm)', '人口密度(人/km²)'],
    rows: [
      { zoneId: 'gbr_london_southeast', values: [142, 610, 960] },
      { zoneId: 'gbr_midlands_north', values: [81, 880, 380] },
      { zoneId: 'gbr_scotland', values: [92, 1380, 70] },
    ],
    examPoint:
      'ロンドン・南東部は国際金融により1人GRDP・人口密度とも突出。イングランド中部〜北部は旧炭田工業地域の再編地域で所得低め。スコットランドは偏西風＋地形効果で多雨(1380mm)・人口希薄・北海油ガス/洋上風力拠点。',
  },
  {
    iso3: 'TUR',
    title: 'トルコの地域別降水・所得・農業指標',
    unitNote: '年降水量(mm)・1人GRDP指数・第1次産業(%)',
    colLabels: ['年降水量(mm)', '1人GRDP指数(全国=100)', '第1次産業割合(%)'],
    rows: [
      { zoneId: 'tur_west_marmara_aegean', values: [720, 134, 9] },
      { zoneId: 'tur_central_anatolia', values: [390, 96, 19] },
      { zoneId: 'tur_southeast_gap', values: [540, 54, 38] },
    ],
    examPoint:
      '北西部マルマラ・エーゲ海沿岸（イスタンブール・イズミル）は工業集積で1人GRDP突出。中央アナトリア高原は内陸半乾燥（390mm）の小麦・牧羊地帯。南東部（GAP開発地域）は農業比重最大・低1人所得の地域。',
  },
  {
    iso3: 'IDN',
    title: 'インドネシアの地域別人口密度・農業/資源指標',
    unitNote: '人口密度(人/km²)・全国人口シェア(%)・パーム油/資源輸出比重指数',
    colLabels: ['人口密度(人/km²)', '全国人口シェア(%)', '1次資源(パーム・鉱物)輸出指数'],
    rows: [
      { zoneId: 'idn_java_bali', values: [1150, 56, 18] },
      { zoneId: 'idn_sumatra', values: [125, 22, 92] },
      { zoneId: 'idn_kalimantan_east', values: [34, 7, 84] },
    ],
    examPoint:
      'ジャワ島は全国面積約7%に人口過半（密度1150人）が集中し工業・都市核心。スマトラ島は広大なプランテーションによるアブラヤシ（パーム油）生産・輸出の主力。カリマンタン等は極めて低密度（34人）で石炭・ニッケル等の資源島域。',
  },
  {
    iso3: 'VNM',
    title: 'ベトナムの地域別人口密度・気候・農工指標',
    unitNote: '人口密度(人/km²)・1月平均気温(℃)・年降水量(mm)',
    colLabels: ['人口密度(人/km²)', '1月平均気温(℃)', '年降水量(mm)'],
    rows: [
      { zoneId: 'vnm_north_red_river', values: [1080, 16, 1680] },
      { zoneId: 'vnm_central_highland', values: [165, 21, 1950] },
      { zoneId: 'vnm_south_mekong', values: [440, 26, 1850] },
    ],
    examPoint:
      '北部紅河デルタ（ハノイ圏）は極めて高密度（1080人）かつ冬1月は16℃へ低下（Cwa気候的冬冷え）。南部メコンデルタ（ホーチミン圏）は低緯度で1月も26℃の常夏・稲作大穀倉。中部・高原は低密度でコーヒー（ロブスタ種）産地。',
  },
  {
    iso3: 'JPN',
    title: '日本の地方別人口密度・工業出荷額・気候指標',
    unitNote: '人口密度(人/km²)・製造品出荷額シェア(%)・1月気温(℃)',
    colLabels: ['人口密度(人/km²)', '全国製造出荷額シェア(%)', '1月平均気温(℃)'],
    rows: [
      { zoneId: 'jpn_hokkaido', values: [65, 2, -3.5] },
      { zoneId: 'jpn_tohoku_hokuriku', values: [135, 11, 1.2] },
      { zoneId: 'jpn_kanto_chubu', values: [860, 59, 5.2] },
      { zoneId: 'jpn_kinki_setouchi', values: [480, 20, 5.8] },
      { zoneId: 'jpn_kyushu_okinawa', values: [315, 8, 8.2] },
    ],
    examPoint:
      '北海道は人口密度全国最小（65人）で1月平均が氷点下。関東・東海・中央高地は京浜・中京・北関東を抱え全国製造出荷額の約6割・高人口密度。九州・沖縄は最も温暖（1月8℃超）。',
  },
];

/**
 * 日本国内統計（japan_geography_v1.json 実数値準拠）の都道府県・貿易港・特産品クロス統計表。
 * 純粋に都道府県名（ア〜ウ）・項目名（カ〜ク）を推測させる問題に使用する。
 */
export const JAPAN_PREF_STAT_MATRICES: StatMatrixSpec[] = [
  {
    id: 'jp_cross_pop_socio',
    title: '主要都道府県の人口密度・昼夜間人口比率・高齢化率・外国人比率',
    unit: '各指標単位',
    sameUnitAcrossCols: false,
    colLabels: ['人口密度(人/km²)', '昼夜間人口比率(%)', '高齢化率(%)', '外国人比率(%)'],
    rows: [
      { countryName: '東京都', values: [6430, 120.7, 22.7, 4.7] },
      { countryName: '愛知県', values: [1450, 101.6, 25.3, 4.0] },
      { countryName: '千葉県', values: [1215, 90.0, 28.0, 3.1] },
      { countryName: '埼玉県', values: [1930, 89.2, 27.6, 3.0] },
      { countryName: '大阪府', values: [4600, 104.2, 27.9, 3.2] },
      { countryName: '秋田県', values: [81, 100.1, 39.0, 0.5] },
      { countryName: '北海道', values: [65, 100.0, 32.8, 0.9] },
      { countryName: '沖縄県', values: [642, 99.8, 23.1, 1.5] },
    ],
    examPoint:
      '東京都は人口密度（6430人）・昼夜間比率（120.7%）・外国人比率とも突出し高齢化率最低。千葉・埼玉は東京への通勤ベッドタウンのため昼夜間人口比率が90%前後と低い。愛知県は自動車関連で外国人比率・昼夜間101%超。秋田県は高齢化率全国首位（39%）、北海道は人口密度全国最下位（65人）。',
  },
  {
    id: 'jp_cross_econ_sector',
    title: '都道府県別の第1次・第2次・第3次産業割合と1人あたり県民所得',
    unit: '各指標単位',
    sameUnitAcrossCols: false,
    colLabels: ['第1次産業(%)', '第2次産業(%)', '第3次産業(%)', '1人県民所得(万円)'],
    rows: [
      { countryName: '東京都', values: [0.4, 14.5, 85.1, 576] },
      { countryName: '沖縄県', values: [3.8, 14.8, 81.4, 216] },
      { countryName: '愛知県', values: [1.9, 34.4, 63.7, 367] },
      { countryName: '群馬県', values: [4.3, 32.1, 63.6, 315] },
      { countryName: '北海道', values: [6.2, 17.5, 76.3, 278] },
      { countryName: '青森県', values: [11.4, 22.1, 66.5, 254] },
    ],
    examPoint:
      '東京と沖縄はともに第3次産業が8割超・第2次産業14%台と酷似しているが、1人あたり県民所得（東京576万円＝1位 vs 沖縄216万円＝低位）で明瞭に識別できる！愛知・群馬は第2次産業30%超の製造集積県、青森・北海道は第1次産業割合が高い。',
  },
  {
    id: 'jp_cross_agri_ind_forest',
    title: '都道府県の農業産出額・製造品出荷額・森林率',
    unit: '各指標単位',
    sameUnitAcrossCols: false,
    colLabels: ['農業産出額(億円)', '製造品出荷額(兆円)', '森林率(%)'],
    rows: [
      { countryName: '北海道', values: [13538, 7.2, 71] },
      { countryName: '愛知県', values: [2950, 51.4, 42] },
      { countryName: '鹿児島県', values: [5192, 2.4, 64] },
      { countryName: '静岡県', values: [2180, 18.2, 64] },
      { countryName: '高知県', values: [1180, 0.6, 84] },
      { countryName: '千葉県', values: [3992, 16.1, 31] },
    ],
    examPoint:
      '農業産出額全国1位は北海道（1.3兆円超）、2位は南九州畜産の鹿児島県（5192億円）。製造品出荷額1位は愛知県（51兆円超）、京葉・首都近郊の千葉県は製造16兆円かつ近郊農業約4千億円、森林率全国1位は高知県（84%）。',
  },
  {
    id: 'jp_cross_specialty_crops',
    title: '日本の主要農産物・品目別 都道府県生産シェア(%)',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['りんご(%)', 'レタス(%)', 'キャベツ(%)', 'みかん(%)', '米(%)'],
    rows: [
      { countryName: '青森県', values: [63, 1, 1, 0, 5] },
      { countryName: '長野県', values: [19, 36, 5, 0, 3] },
      { countryName: '愛知県', values: [0, 2, 20, 2, 1] },
      { countryName: '群馬県', values: [1, 4, 19, 0, 1] },
      { countryName: '和歌山県', values: [0, 0, 0, 21, 1] },
      { countryName: '新潟県', values: [0, 1, 1, 0, 9] },
    ],
    examPoint:
      'りんご約6割＝青森県、冷涼高冷地を活かした抑制栽培レタス首位（36%）＝長野県、冬春キャベツ（20%）＝愛知県、嬬恋村の夏秋キャベツ（19%）＝群馬県、温州みかん首位＝和歌山県、米の単県首位＝新潟県。',
  },
  {
    id: 'jp_cross_livestock_dairy',
    title: '畜産4品目（生乳・肉用牛・豚・ブロイラー）都道府県全国シェア(%)',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['生乳(%)', '肉用牛(%)', '豚(%)', 'ブロイラー(肉鶏 %)'],
    rows: [
      { countryName: '北海道', values: [57, 19, 6, 4] },
      { countryName: '鹿児島県', values: [2, 20, 19, 18] },
      { countryName: '宮崎県', values: [1, 12, 12, 19] },
      { countryName: '岩手県', values: [3, 6, 5, 16] },
      { countryName: '栃木県', values: [5, 4, 4, 1] },
    ],
    examPoint:
      '生乳約57%＝北海道の一強。肉用牛と豚で1位（約20%・19%）＆シラス台地畜産王国＝鹿児島県。ブロイラー1位（約19%）＝宮崎県、東北最大のブロイラー・肉畜県＝岩手県、本州最大の生乳県（関東生鮮出荷）＝栃木県。',
  },
  {
    id: 'jp_cross_veg_onion_potato',
    title: '露地野菜・促成野菜5品目の都道府県全国シェア(%)',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['たまねぎ(%)', 'じゃがいも(%)', 'ピーマン(%)', 'なす(%)', '日本なし(%)'],
    rows: [
      { countryName: '北海道', values: [65, 79, 0, 0, 0] },
      { countryName: '佐賀県', values: [11, 2, 0, 1, 1] },
      { countryName: '宮崎県', values: [1, 1, 21, 7, 1] },
      { countryName: '高知県', values: [0, 0, 10, 14, 1] },
      { countryName: '茨城県', values: [1, 3, 25, 4, 10] },
      { countryName: '千葉県', values: [1, 3, 1, 3, 14] },
    ],
    examPoint:
      'たまねぎ(65%)・じゃがいも(79%)＝北海道一強、たまねぎ2位＝温暖佐賀県。冬春促成栽培のピーマン1位＝茨城県、2位＝宮崎県、なす1位＝高知県。日本なし1位＝千葉県。',
  },
  {
    id: 'jp_cross_fruit_multi',
    title: '主要果樹5品目（もも・ぶどう・さくらんぼ・みかん・りんご）全国シェア(%)',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['もも(%)', 'ぶどう(%)', 'さくらんぼ(%)', 'みかん(%)', 'りんご(%)'],
    rows: [
      { countryName: '山梨県', values: [32, 25, 4, 0, 0] },
      { countryName: '福島県', values: [21, 3, 2, 0, 4] },
      { countryName: '山形県', values: [7, 10, 74, 0, 10] },
      { countryName: '愛媛県', values: [0, 1, 0, 17, 0] },
      { countryName: '青森県', values: [1, 1, 3, 0, 63] },
    ],
    examPoint:
      '甲府盆地などの扇状地でもも・ぶどう二冠＝山梨県。さくらんぼ約74%＝山形県、もも2位＝福島県、りんご63%＝青森県、みかん上位＝愛媛県・和歌山県。',
  },
  {
    id: 'jp_cross_aquaculture',
    title: '海面養殖4品目（ホタテ・カキ・ノリ・ブリ類）都道府県シェア(%)',
    unit: '%',
    sameUnitAcrossCols: true,
    colLabels: ['ホタテ貝(%)', 'カキ(殻付 %)', 'ノリ類(%)', 'ブリ・カンパチ(%)'],
    rows: [
      { countryName: '北海道', values: [78, 2, 0, 0] },
      { countryName: '広島県', values: [0, 61, 1, 0] },
      { countryName: '佐賀県', values: [0, 1, 24, 0] },
      { countryName: '鹿児島県', values: [0, 0, 0, 31] },
      { countryName: '宮城県', values: [3, 18, 9, 1] },
    ],
    examPoint:
      'オホーツク海等の冷水性ホタテ貝（約8割）＝北海道、瀬戸内海波静かな内湾のカキ（約6割）＝広島県、干潟の広い有明海ノリ（約1/4）＝佐賀県、黒潮暖海のブリ・カンパチ養殖首位＝鹿児島県。',
  },
  {
    id: 'jp_cross_ports_airports',
    title: '日本の主要貿易港・国際空港の貿易構造比較',
    unit: '兆円 / %',
    sameUnitAcrossCols: false,
    colLabels: ['貿易総額(兆円)', '輸出構成比(%)', '機械・半導体/車比重(%)'],
    rows: [
      { countryName: '東京港', values: [18.5, 29, 42] },
      { countryName: '成田国際空港', values: [17.9, 51, 78] },
      { countryName: '名古屋港', values: [16.8, 66, 82] },
      { countryName: '横浜港', values: [13.6, 54, 68] },
      { countryName: '千葉港', values: [9.4, 24, 15] },
    ],
    examPoint:
      '首都圏消費向けコンテナ輸入が7割超の「入超港」＝東京港。輸出額日本一（完成車・自動車部品特化で輸出約2/3）＝名古屋港。軽薄短小な半導体・精密電子（航空貨物）特化＝成田国際空港。原油・LNG等エネルギー資源輸入型＝千葉港。',
  },
  {
    id: 'jp_cross_renewable_tourism',
    title: '再生可能エネルギー特性・外国人宿泊客数・観光構造の地域比較',
    unit: '各指標指標',
    sameUnitAcrossCols: false,
    colLabels: ['外国人延べ宿泊(万人泊)', '風力発電指数', '地熱発電指数', '高齢化率(%)'],
    rows: [
      { countryName: '東京都', values: [4500, 4, 0, 22.7] },
      { countryName: '京都府', values: [1400, 8, 0, 29.5] },
      { countryName: '北海道', values: [850, 88, 35, 32.8] },
      { countryName: '青森県', values: [35, 100, 12, 34.8] },
      { countryName: '大分県', values: [120, 12, 100, 34.2] },
    ],
    examPoint:
      '外国人宿泊トップ東京・京都。北海道は観光宿泊大かつ風力・広用地再エネ上位。青森県は強風と海岸平地を活かした風力発電導入首位。大分県（八丁原等）は火山帯を活かした地熱発電日本1位。',
  },
];

/**
 * japan_geography_v1.json の実データ（charts と prefRankings）を
 * StatMatrixSpec 形式に変換して日本国内統計ドリルで使用できるようにする。
 */
export function extractJapanDomesticMatrices(
  japanData: JapanGeographyDataset | null | undefined,
): StatMatrixSpec[] {
  const result: StatMatrixSpec[] = [];
  const charts = japanData?.domesticStats?.charts ?? [];

  for (const ch of charts) {
    if (!ch.categories || ch.categories.length < 4 || !ch.series || ch.series.length < 2) {
      continue;
    }
    const colLabels = ch.series.map((s) => s.name);
    const rows = ch.categories.map((cat, idx) => ({
      countryName: cat,
      values: ch.series.map((s) => Number(s.values[idx] ?? 0)),
    }));

    result.push({
      id: `jp_chart_${ch.id}`,
      title: ch.title,
      unit: ch.unit || '%',
      sameUnitAcrossCols: true,
      colLabels,
      rows,
      examPoint: ch.examPoint ?? ch.subtitle ?? '日本の地域別統計の違いを因果関係で整理しよう。',
    });
  }

  return result;
}
