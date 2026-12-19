import type { Geometry } from 'geojson';

/**
 * schema_v1.json に対応するフロントエンド用 TypeScript 型定義
 */

export type ImportanceRank = 'S' | 'A' | 'B' | 'C';

export interface PastExamRef {
  examId: string;
  questionId?: string;
  questionLabel: string;
  note?: string;
}

export interface ExamMeta {
  isFrequent: boolean;
  importance: ImportanceRank;
  pastExamRefs: PastExamRef[];
}

export interface KnowledgeDeepDive {
  mechanism?: string;
  historicalShift?: string;
  examTrap?: string;
  compareNote?: string;
  relatedIso3s?: string[];
}

export interface ExamConfusionPair {
  partnerIso3: string;
  partnerNameJa: string;
  title: string;
  diffPoint: string;
}

export interface ExamCheatSheet {
  oneLineKey: string;
  mustMemorizeStats: string[];
  commonConfusions: ExamConfusionPair[];
}

export interface KnowledgeItem {
  id: string;
  category?: string;
  label: string;
  detail?: string;
  worldRank?: number | null;
  worldRankNote?: string;
  clozeTerms?: string[];
  tags?: string[];
  deepDive?: KnowledgeDeepDive;
  examMeta: ExamMeta;
}

export interface ClimateCity {
  cityId: string;
  nameJa: string;
  nameEn?: string;
  lat: number;
  lng: number;
  elevationM?: number | null;
  koppenCode: string;
  koppenNameJa?: string;
  factors: string[];
  monthlyTempC: number[];
  monthlyPrecipMm: number[];
  dataSource?: string;
  examMeta: ExamMeta;
}

export interface ReligionShare {
  name: string;
  percent?: number | null;
}

export interface QuickOverview {
  headline: string;
  summary: string;
  keyPoints: string[];
}

export interface DailyLifePhoto {
  url: string;
  caption: string;
  credit: string;
}

export interface DailyLifeInfo {
  summary: string;
  food: string;
  housing: string;
  streetNote: string;
  photos: DailyLifePhoto[];
}

export type KoppenGroup = 'A' | 'B' | 'C' | 'D' | 'E';

export interface ThematicAttributes {
  koppenGroup: KoppenGroup;
  koppenMain: string;
  annualPrecipMm: number;
  agricultureMain: string;
  meanElevationM: number;
  religionMain: string;
  languageFamilyMain: string;
  colonialMaster?: string;
  colonialNote?: string;
}

export interface SectorShare {
  primaryPct: number;
  secondaryPct: number;
  tertiaryPct: number;
}

export interface AgePyramidBin {
  ageGroup: string;
  malePct: number;
  femalePct: number;
}

export interface PopHistoryPoint {
  year: string;
  popMan: number;
}

export interface CountryStats {
  population: number;
  areaKm2: number;
  populationDensity: number;
  gdpBillionUsd: number;
  gdpPerCapitaUsd: number;
  gdpWorldRank?: number | null;
  urbanPopRatePct: number;
  sectorShare: SectorShare;
  agePyramid: AgePyramidBin[];
  pyramidType: string;
  fertilityRate?: number | null;
  femaleLaborPct?: number | null;
  remittanceGdpPct?: number | null;
  popHistory?: PopHistoryPoint[];
  dataYear: string;
}

export interface CountryRelation {
  partnerIso3: string;
  partnerNameJa: string;
  category: 'trade' | 'migration' | 'history' | 'tourism';
  direction: 'outgoing' | 'incoming' | 'mutual';
  summary: string;
}

export type HighlightPlacement = 'overview' | 'industry' | 'population' | 'culture';

export interface HighlightVisualBase {
  id: string;
  placement: HighlightPlacement;
  title: string;
  subtitle?: string;
  note?: string;
  source?: string;
}

export interface HighlightDonutVisual extends HighlightVisualBase {
  kind: 'donut';
  slices: { label: string; value: number; color: string }[];
  unit?: string;
}

export interface HighlightLineVisual extends HighlightVisualBase {
  kind: 'line';
  series: { label: string; value: number }[];
  unit: string;
}

export interface HighlightBarVisual extends HighlightVisualBase {
  kind: 'bar';
  bars: { label: string; value: number; isTarget?: boolean; color?: string }[];
  unit: string;
  maxValue?: number;
}

export interface HighlightTableVisual extends HighlightVisualBase {
  kind: 'table';
  headers: string[];
  rows: string[][];
}

export type HighlightVisual =
  | HighlightDonutVisual
  | HighlightLineVisual
  | HighlightBarVisual
  | HighlightTableVisual;

export interface TopCity {
  nameJa: string;
  popMan: number;
  metroPopMan?: number;
  lng: number;
  lat: number;
  isCapital: boolean;
  note: string;
}

export interface SpecialRegion {
  name: string;
  tag: string;
  lng: number;
  lat: number;
  zoom: number;
  description: string;
}

export interface PlaceSubFeature {
  label: string;
  category?: string;
  summary?: string;
  detailLines?: string[];
  fillColor: string;
  geometry: Geometry;
  lineDash?: boolean;
  lineWidth?: number;
}

export interface SubnationalBoundaryLine {
  id: string;
  name: string;
  criterion: string;
  sideALabel: string;
  sideBLabel: string;
  examPoint: string;
  coordinates: [number, number][];
  color: string;
}

export interface SubnationalZone {
  id: string;
  name: string;
  tag: string;
  climateAndSoil: string;
  agriculture: string;
  industryAndResources: string;
  citiesAndCulture: string;
  examTrap: string;
  lng: number;
  lat: number;
  zoom: number;
  bounds?: [number, number, number, number];
  polygon?: [number, number][];
  color: string;
}

export interface SubnationalProfile {
  headline: string;
  summary: string;
  diagramId?: string;
  boundaryLines: SubnationalBoundaryLine[];
  comparisonTable: {
    caption: string;
    headers: string[];
    rows: string[][];
  };
  zones: SubnationalZone[];
}

export interface PlaceEntry {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  summary: string;
  lng: number;
  lat: number;
  zoom: number;
  iso3?: string;
  bounds?: [number, number, number, number];
  geometry?: Geometry;
  subFeatures?: PlaceSubFeature[];
  photoUrl?: string;
  photoCaption?: string;
  photoCredit?: string;
  skipCameraMove?: boolean;
  skipPopup?: boolean;
}

export interface CountryPowerProfile {
  year: string;
  totalGenTwh?: number | null;
  perCapitaKwh?: number | null;
  coalPct: number;
  gasPct: number;
  oilPct: number;
  hydroPct: number;
  nuclearPct: number;
  windSolarPct: number;
  otherRenewPct: number;
  fossilPct: number;
  renewablesPct: number;
  summaryNote?: string | null;
}

export interface CountryAgricultureProfile {
  year: string;
  agriculturalLandPct?: number | null;
  arableHaPerPerson?: number | null;
  worldRanks: {
    item: string;
    rank: number;
    sharePct?: number | null;
  }[];
  summaryNote: string;
}

export interface CountryTourismProfile {
  year: string;
  arrivalsMan?: number | null;
  worldRank?: number | null;
  highlights: string[];
  note: string;
}

export interface CountryData {
  iso3: string;
  nameJa: string;
  nameEn: string;
  region: string;
  subRegion: string;
  capital: string;
  isBasicEntry?: boolean;
  quickOverview?: QuickOverview;
  dailyLife?: DailyLifeInfo;
  thematic?: ThematicAttributes;
  stats?: CountryStats;
  topCities?: TopCity[];
  specialRegions?: SpecialRegion[];
  subnational?: SubnationalProfile;
  examCheatSheet?: ExamCheatSheet;
  relations?: CountryRelation[];
  highlightVisuals?: HighlightVisual[];
  powerProfile?: CountryPowerProfile;
  agricultureProfile?: CountryAgricultureProfile;
  tourismProfile?: CountryTourismProfile;
  examSummary: {
    rank: ImportanceRank;
    manualRankOverride?: ImportanceRank | null;
    appearanceCount: number;
    years: string[];
    frequentTopics: string[];
  };
  nature: {
    orogenicBelts: string[];
    summary?: string;
    items: KnowledgeItem[];
  };
  climate: {
    koppenCodes: string[];
    summary: string;
    cities: ClimateCity[];
  };
  industry: {
    whittleseyTypes: string[];
    agriculture: KnowledgeItem[];
    resourcesAndEnergy: KnowledgeItem[];
    industrialRegions: KnowledgeItem[];
    trade: {
      majorExports: string[];
      majorImports?: string[];
      majorPartners: string[];
      note?: string;
    };
  };
  cultureAndHistory: {
    languageFamily: string;
    officialLanguages: string[];
    religions: ReligionShare[];
    ethnicGroups: string[];
    regionalIntegrations: string[];
    historicalContext: KnowledgeItem[];
  };
}

export interface CountriesDataset {
  schemaVersion: string;
  generatedAt: string;
  examCoverage: string[];
  countries: Record<string, CountryData>;
}

export type GeoLayerType =
  | 'mountain_range'
  | 'river'
  | 'ocean_current'
  | 'plate_boundary'
  | 'landform_point'
  | 'strait_canal'
  | 'capitals'
  | 'volcanoes'
  | 'resources';

export interface GeoLayerProperties {
  id: string;
  layerType: GeoLayerType;
  subType?: string;
  subTypeJa?: string;
  flowDirection?: string;
  nameJa: string;
  relatedCountries: string[];
  summary: string;
  importance: ImportanceRank;
  pastExamYears?: string[];
  photoUrl?: string;
  photoCaption?: string;
  photoCredit?: string;
  skipCameraMove?: boolean;
}

export interface GeoCountryProperties {
  iso3: string;
  nameEn: string;
  nameJaNe?: string;
  continent?: string;
  koppenGroup?: KoppenGroup;
  koppenMain?: string;
  annualPrecipMm?: number;
  agricultureMain?: string;
  meanElevationM?: number;
  religionMain?: string;
  languageFamilyMain?: string;
  populationDensity?: number;
  gdpPerCapitaUsd?: number;
  colonialMaster?: string;
  colonialNote?: string;
}

export interface PastExamQuestion {
  questionId: string;
  examId: string;
  year: number;
  session: 'main' | 'makeup';
  sessionLabel?: string;
  daimon?: number;
  toi?: number;
  answerNo?: number;
  points?: number;
  questionLabel: string;
  title: string;
  promptSummary?: string;
  relatedCountries: string[];
  relatedLayerIds?: string[];
  topicTags: string[];
  clipImagePath: string | null;
  clipPdfPath: string | null;
  choicesCount: number;
  choiceLabels?: string[];
  correctAnswer: number;
  explanation?: string;
  isPrototypeSample?: boolean;
}

export interface PastExamsDataset {
  schemaVersion: string;
  generatedAt: string;
  questions: PastExamQuestion[];
}

export interface LayerVisibilityState {
  mountain_range: boolean;
  river: boolean;
  ocean_current: boolean;
  plate_boundary: boolean;
  landform_point: boolean;
  strait_canal: boolean;
  capitals: boolean;
  volcanoes: boolean;
  resources: boolean;
}

export type SeasonalPhase = 'jan' | 'avg' | 'jul';
export type EnsoPhase = 'normal' | 'elnino' | 'lanina';

export interface ClimateOverlayState {
  pressureWind: boolean;
  season: SeasonalPhase;
  monsoon: boolean;
  localWind: boolean;
  enso: boolean;
  ensoPhase: EnsoPhase;
  cyclone: boolean;
}

export type MapColorMode =
  | 'heatmap'
  | 'koppen'
  | 'precipitation'
  | 'soil'
  | 'agriculture'
  | 'elevation'
  | 'orogenic'
  | 'religion'
  | 'language'
  | 'colonial'
  | 'population_density'
  | 'gdp_per_capita'
  | 'org_bloc'
  | 'marked'
  | 'plain';

export type AppViewMode = 'map' | 'blank' | 'practice' | 'rankings' | 'systematic' | 'japan';

export type RankingCategory = 'agriculture' | 'resource' | 'industry' | 'society';

export type GuideChartKind = 'stacked_bar' | 'grouped_bar' | 'line' | 'pie';

export interface GuideChartSeries {
  name: string;
  color?: string;
  values: number[];
}

export interface GuideChartSpec {
  id: string;
  kind: GuideChartKind;
  title: string;
  subtitle?: string;
  unit: string;
  categories?: string[];
  series: GuideChartSeries[];
  note?: string;
  examPoint?: string;
  source?: string;
  dataYear?: string;
}

export interface WorldFlowArc {
  id: string;
  fromName: string;
  fromIso3?: string;
  fromCoords: [number, number];
  toName: string;
  toIso3?: string;
  toCoords: [number, number];
  value: number;
  displayValue: string;
  routeLabel?: string;
  color?: string;
  note: string;
}

export interface WorldFlowMap {
  id: string;
  title: string;
  subtitle: string;
  unit: string;
  source: string;
  dataYear: string;
  centerMode: 'atlantic' | 'pacific';
  examPoint: string;
  arcs: WorldFlowArc[];
}

export interface RankingEntry {
  iso3: string;
  nameJa: string;
  value: number;
  sharePct?: number;
  note?: string;
}

export interface WorldRankingItem {
  id: string;
  category: RankingCategory;
  title: string;
  unit: string;
  dataYear: string;
  source: string;
  examTrap: string;
  primaryLabel: string;
  primaryTop: RankingEntry[];
  secondaryLabel?: string;
  secondaryTop?: RankingEntry[];
  tags: string[];
}

export interface ScatterPlotPoint {
  iso3: string;
  nameJa: string;
  x: number;
  y: number;
  group: string;
  color: string;
  note?: string;
}

export interface WorldScatterChart {
  id: string;
  title: string;
  subtitle: string;
  xLabel: string;
  yLabel: string;
  quadrants: [string, string, string, string];
  examPoint: string;
  points: ScatterPlotPoint[];
}

export interface WorldRankingsDataset {
  schemaVersion: string;
  generatedAt: string;
  items: WorldRankingItem[];
  scatters: WorldScatterChart[];
  comparisonCharts?: GuideChartSpec[];
  flowMaps?: WorldFlowMap[];
}

export interface SystematicTableData {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface SystematicDeepDive {
  heading: string;
  body: string;
}

export interface SystematicTopic {
  id: string;
  categoryId: string;
  title: string;
  summary: string;
  diagramId?: string;
  keyPoints: string[];
  examTraps: string[];
  tables?: SystematicTableData[];
  charts?: GuideChartSpec[];
  deepDive?: SystematicDeepDive[];
  relatedCountries?: string[];
  tags: string[];
}

export interface SystematicCategory {
  id: string;
  label: string;
  description: string;
}

export interface SystematicGuideDataset {
  schemaVersion: string;
  generatedAt: string;
  categories: SystematicCategory[];
  topics: SystematicTopic[];
}

export interface JapanMapSkillTopic {
  id: string;
  title: string;
  badge: string;
  diagramId?: string;
  summary: string;
  checkPoints: string[];
  comparisonTable?: SystematicTableData;
}

export interface JapanRegionEntry {
  id: string;
  name: string;
  prefectures: string;
  lng: number;
  lat: number;
  zoom: number;
  climateNote: string;
  agricultureNote: string;
  industryNote: string;
  urbanAndDisasterNote: string;
  examPoints: string[];
}

export interface JapanPrefRankingEntry {
  pref: string;
  value: number;
  sharePct?: number;
  note?: string;
}

export interface JapanPrefRankingItem {
  id: string;
  category: string;
  title: string;
  unit: string;
  dataYear: string;
  source: string;
  examTrap: string;
  entries: JapanPrefRankingEntry[];
}

export interface JapanDomesticStats {
  charts: GuideChartSpec[];
  prefRankings: JapanPrefRankingItem[];
}

export interface JapanGeographyDataset {
  schemaVersion: string;
  generatedAt: string;
  mapSkills: JapanMapSkillTopic[];
  regions: JapanRegionEntry[];
  domesticStats?: JapanDomesticStats;
}

export type TimeSliderCategory = 'trade' | 'energy' | 'agriculture' | 'industry' | 'population';

export interface TimeSliderDatum {
  label: string;
  iso3?: string;
  value: number;
  note?: string;
  color?: string;
}

export interface TimeSliderFrame {
  yearLabel: string;
  periodNote: string;
  items: TimeSliderDatum[];
}

export interface TimeSeriesSliderItem {
  id: string;
  category: TimeSliderCategory;
  title: string;
  subtitle: string;
  displayMode: 'ranking_bar' | 'stacked_share';
  unit: string;
  source: string;
  shiftSummary: string;
  relatedIso3s: string[];
  frames: TimeSliderFrame[];
}

export interface TimeSeriesSlidersDataset {
  schemaVersion: string;
  generatedAt: string;
  sliders: TimeSeriesSliderItem[];
}

export type PhotoEncyclopediaCategory =
  | 'housing'
  | 'agriculture'
  | 'landform'
  | 'urban'
  | 'industry_energy';

export interface PhotoEncyclopediaEntry {
  id: string;
  category: PhotoEncyclopediaCategory;
  title: string;
  locationLabel: string;
  koppenCodes: string[];
  photoUrl: string;
  photoCredit: string;
  visualClues: string[];
  inferenceSummary: string;
  examPoint: string;
  relatedIso3s: string[];
  lat: number;
  lng: number;
  zoom: number;
}

export interface PhotoEncyclopediaDataset {
  schemaVersion: string;
  generatedAt: string;
  entries: PhotoEncyclopediaEntry[];
}

export type MockQuestionCategory =
  | 'nature_climate'
  | 'agriculture'
  | 'resource_industry'
  | 'population_urban'
  | 'culture_regional'
  | 'map_disaster';

export interface MockQuestionTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface MockQuestionDialogue {
  speaker: string;
  text: string;
}

export interface MockQuestion {
  id: string;
  category: MockQuestionCategory;
  title: string;
  leadText: string;
  dialogues?: MockQuestionDialogue[];
  table?: MockQuestionTable;
  questionText: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  keyTakeaway: string;
  relatedIso3s: string[];
}

export interface MockQuestionsDataset {
  schemaVersion: string;
  generatedAt: string;
  questions: MockQuestion[];
}

export type ResourceCategory =
  | 'energy'
  | 'base_metal'
  | 'rare_metal'
  | 'alloy_fertilizer'
  | 'precious';

export type ResourceType =
  | 'oil'
  | 'natural_gas'
  | 'coal'
  | 'uranium'
  | 'iron'
  | 'copper'
  | 'bauxite'
  | 'tin'
  | 'zinc'
  | 'lead'
  | 'lithium'
  | 'cobalt'
  | 'nickel'
  | 'rare_earth'
  | 'graphite'
  | 'tungsten'
  | 'titanium'
  | 'manganese'
  | 'chromium'
  | 'molybdenum'
  | 'phosphate'
  | 'potash'
  | 'gold'
  | 'diamond'
  | 'silver'
  | 'platinum';

export interface ResourceSiteProperties {
  id: string;
  nameJa: string;
  resourceType: ResourceType;
  resourceLabel: string;
  resourceCategory: ResourceCategory;
  orogenicType: string;
  countryIso3: string;
  importance: ImportanceRank;
  summary: string;
}

export interface IntlOrgTier {
  id: string;
  label: string;
  color: string;
}

export interface IntlOrgMemberInfo {
  tier: string;
  statusLabel: string;
  note?: string;
}

export interface IntlOrgDefinition {
  id: string;
  nameJa: string;
  shortLabel: string;
  summary: string;
  examPoint: string;
  tiers: IntlOrgTier[];
  members: Record<string, IntlOrgMemberInfo>;
}

export interface IntlOrgsDataset {
  schemaVersion: string;
  generatedAt: string;
  orgs: IntlOrgDefinition[];
}
