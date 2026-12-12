export const CURRENT_SCHEMA_VERSION = 2;

export type ThemeFontStyle = 'serif' | 'sans' | 'mono';

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-argon';

export interface ThemePalette {
  name: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  surfaceElev: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  danger: string;
  success: string;
  border: string;
  fontStyle?: ThemeFontStyle;
}

export interface CampaignManifest {
  worldName: string;
  theme: {
    bg: string;
    surface: string;
    text: string;
    accent: string;
    danger: string;
    fontStyle: ThemeFontStyle;
  };
  hudConfig: HudConfig;
  map: Array<{
    id: string;
    name: string;
    x: number;
    y: number;
    connections: string[];
    status: string;
    description: string;
    faction?: string;
    threat?: number;
    pois?: string[];
  }>;
}

export interface HudConfig {
  currency1Label: string;
  currency1Symbol: string;
  currency2Label: string;
  currency2Symbol: string;
  localThreatLabel: string;
  majorThreatLabel: string;
  commsLabel: string;
  abilitiesLabel?: string;
  zones: [string, string, string];
}

export interface AbilityEntry {
  id: string;
  name: string;
  category: string;
  cost: string;
  effect: string;
  uses: number | null;
  maxUses: number | null;
  notes?: string;
}

export type CampaignScope = 'oneshot' | 'mission' | 'linear' | 'sandbox';

export interface StoryArcState {
  mode: CampaignScope;
  currentChapter: number;
  totalChapters: number;
  chapterTitle: string;
  chapterGoal: string;
  completed?: boolean;
}

export interface DirectorBoard {
  canonLocks: string[];
  stageTruth: string;
  offscreenThreads: string[];
}

export type ProgressClockKind = 'danger' | 'rival' | 'opportunity';

export interface ProgressClock {
  id: string;
  name: string;
  segments: 4 | 6 | 8;
  filled: number;
  kind: ProgressClockKind;
  trigger: string;
  completed: boolean;
  lastTickedTurn?: number;
}

export type WorldBeatKind = 'danger' | 'rival' | 'ally' | 'stage' | 'opportunity';

export interface WorldBeat {
  id: string;
  kind: WorldBeatKind;
  title: string;
  detail: string;
  clock?: {
    filled: number;
    segments: 4 | 6 | 8;
    color: string;
  };
}

export interface SkillEntry {
  name: string;
  value: number;
}

export interface InjuryEntry {
  id: string;
  name: string;
  tier: number;
  penaltyPct: number;
  notes?: string;
}

export interface CharacterSheet {
  name: string;
  alias: string;
  tier: string;
  background: string;
  complication: string;
  currency1: number;
  currency2: number;
  localThreat: number;
  majorThreat: number;
  harmTier: number;
  injuries: InjuryEntry[];
  skills: SkillEntry[];
  locationId: string;
  transportLocationId: string;
  transportName: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  zoneIdx: number;
  concealed: boolean;
  qty: number;
  ammo: number | null;
  maxAmmo: number | null;
  condition: string;
  hot: boolean;
  notes: string;
}

export type LocationBiome =
  | 'village'
  | 'river'
  | 'forest'
  | 'hills'
  | 'mountain'
  | 'ruins'
  | 'crypt'
  | 'volcanic'
  | 'coast'
  | 'desert'
  | 'urban';

export interface LocationNode {
  id: string;
  name: string;
  subtitle: string;
  description?: string;
  status?: string;
  x: number;
  y: number;
  faction: string;
  threat: number;
  surveillance: string;
  connections: string[];
  pois: string[];
  biome?: LocationBiome;
  elevationFt?: number;
}

export interface NpcRecord {
  id: string;
  name: string;
  role: string;
  faction: string;
  trust: number;
  status: string;
  location: string;
  locationId?: string | null;
  attitude?: number;
  wants?: string;
  knowsAboutPC?: string;
  voiceNote?: string;
  lastShiftedTurn?: number;
  debt: string;
  notes: string;
}

export type LooseEndStatus = 'NEW' | 'HOT' | 'PAID_OFF';

export interface LooseEndEntry {
  id: string;
  title: string;
  locationId: string | null;
  status: LooseEndStatus;
  detail: string;
}

export interface CommsMessage {
  id: string;
  sender: string;
  time: string;
  text: string;
  unread: boolean;
}

export interface ScannerFeedItem {
  id: string;
  time: string;
  headline: string;
  detail: string;
}

export interface QuestJob {
  id: string;
  title: string;
  client: string;
  locationId: string;
  pay: string;
  status: 'ACTIVE' | 'COMPLETED' | 'FAILED' | string;
  notes: string;
}

export interface ChronicleEntry {
  turnRange: string;
  summary: string;
}

export interface LoreEntry {
  id: string;
  title: string;
  keywords: string[];
  summary: string;
}

export interface SceneState {
  presentNpcs: string[];
  objective: string;
  facts: string[];
}

export interface TransactionRecord {
  turn: number;
  kind: 'c1' | 'c2';
  amount: number;
  reason: string;
  before: number;
  after: number;
}

export type ShopItemType = 'item' | 'ammo' | 'heal' | 'service';

export interface ShopItem {
  name: string;
  price: number;
  type: ShopItemType;
  zoneIdx?: number;
  qty?: number;
  ammo?: number | null;
  maxAmmo?: number | null;
  notes?: string;
  purchased?: boolean;
}

export interface ShopOffer {
  vendor: string;
  subtitle?: string;
  items: ShopItem[];
}

export interface CombatEnemy {
  name: string;
  hp?: number;
  maxHp?: number;
  status: string;
  distance: string;
  intent?: string;
}

export interface CombatState {
  active: boolean;
  range: string;
  cover: string;
  playerCover?: string;
  environment: string;
  enemies: CombatEnemy[];
}

export interface RollModifier {
  label: string;
  value: number;
}

export interface PendingRoll {
  skill: string;
  dice?: string;
  mode?: 'under' | 'oracle';
  base_pct: number;
  modifiers: RollModifier[];
  target_pct: number;
  stakes: string;
}

export interface DeltaPill {
  text: string;
  tone: '' | 'pos' | 'neg';
}

export interface DisplayRoll {
  skill: string;
  roll: number;
  target: number;
  outcome: string;
  tone: 'success' | 'warn' | 'danger';
}

export interface ChatMessage {
  id: string;
  role: 'gm' | 'player' | 'roll' | 'system';
  text: string;
  time: string;
  model?: string;
  elapsed?: string;
  deltas?: DeltaPill[];
  beats?: WorldBeat[];
  displayRoll?: DisplayRoll;
  truncated?: boolean;
}

export interface Obituary {
  name: string;
  alias: string;
  worldName: string;
  tier: string;
  daysSurvived: number;
  turnsPlayed: number;
  finalCash: string;
  cause: string;
  highlights: string[];
  diedAt: string;
}

export interface GameClock {
  day: number;
  minutes: number;
}

export interface BeatCheckpoint {
  id: string;
  day: number;
  timeStr: string;
  locationName: string;
  label: string;
  turnCount: number;
  snapshotJson: string;
}

export interface Campaign {
  schemaVersion?: number;
  slotId: number;
  status: 'ALIVE' | 'DEAD';
  createdAt: number;
  updatedAt: number;
  turnCount: number;
  lastCompressedTurn: number;
  worldName: string;
  rulesMd?: string;
  worldMd?: string;
  manifest?: CampaignManifest | null;
  sessionTheme: ThemePalette | null;
  hudConfig: HudConfig;
  character: CharacterSheet;
  clock: GameClock;
  inventory: InventoryItem[];
  abilities: AbilityEntry[];
  storyArc: StoryArcState;
  director: DirectorBoard;
  clocks: ProgressClock[];
  locations: LocationNode[];
  npcs: NpcRecord[];
  looseEnds: LooseEndEntry[];
  messages: CommsMessage[];
  scanner: ScannerFeedItem[];
  jobs: QuestJob[];
  chronicle: ChronicleEntry[];
  lorebook: LoreEntry[];
  graveyard: Obituary[];
  sceneState: SceneState;
  suggestedChoices: string[];
  recentTransactions: TransactionRecord[];
  combat: CombatState;
  activeShop: ShopOffer | null;
  pendingRoll: PendingRoll | null;
  chat: ChatMessage[];
  checkpoints: BeatCheckpoint[];
  undoStack: Omit<Campaign, 'undoStack'>[];
  obituary: Obituary | null;
}

export interface StateDeltas {
  currency1_delta?: number;
  currency1_reason?: string;
  currency2_delta?: number;
  currency2_reason?: string;
  local_threat_delta?: number;
  major_threat_delta?: number;
  time_minutes_elapsed?: number;
  minutes_delta?: number;
  set_time?: string;
  advance_day?: boolean;
  location_id?: string;
  moved_to?: string;
  transport_location_id?: string;
  shop_offer?: ShopOffer | null;
  tier_label?: string;
  rank?: string;
  harm_tier?: number;
  harm_tier_delta?: number;
  is_dead?: boolean;
  cause_of_death?: string;
  injuries_add?: Array<{ name: string; tier?: number; penaltyPct?: number; notes?: string }>;
  injuries_remove?: string[];
  skill_changes?: Array<{ name: string; delta: number }>;
  items_add?: Array<{
    name: string;
    zoneIdx?: number;
    concealed?: boolean;
    qty?: number;
    ammo?: number | null;
    maxAmmo?: number | null;
    condition?: string;
    hot?: boolean;
    notes?: string;
  }>;
  items_remove?: string[];
  items_ammo_delta?: Array<{ name: string; delta?: number; setHot?: boolean }>;
  npcs_upsert?: Array<{
    name: string;
    role?: string;
    faction?: string;
    trust_delta?: number;
    trust_set?: number;
    attitude?: number;
    attitude_delta?: number;
    locationId?: string | null;
    wants?: string;
    knowsAboutPC?: string;
    voiceNote?: string;
    status?: string;
    location?: string;
    debt?: string;
    notes?: string;
  }>;
  loose_ends_upsert?: Array<{
    title: string;
    locationId?: string | null;
    status?: LooseEndStatus | string;
    detail?: string;
  }>;
  messages_add?: Array<{ sender?: string; text: string }>;
  scanner_add?: Array<{ headline: string; detail?: string }>;
  jobs_upsert?: Array<{
    title: string;
    client?: string;
    locationId?: string;
    pay?: string;
    status?: string;
    notes?: string;
  }>;
  locations_upsert?: Array<{
    id: string;
    name?: string;
    subtitle?: string;
    x?: number;
    y?: number;
    faction?: string;
    threat?: number;
    surveillance?: string;
    connections?: string[];
    poi_add?: string;
    biome?: LocationBiome;
    elevationFt?: number;
  }>;
  combat?: Partial<CombatState>;
  abilities_upsert?: Array<{
    name: string;
    category?: string;
    cost?: string;
    effect?: string;
    uses?: number | null;
    maxUses?: number | null;
    uses_delta?: number;
    notes?: string;
  }>;
  abilities_remove?: string[];
  abilities_reset_uses?: boolean;
  story_arc?: {
    mode?: CampaignScope | 'open';
    currentChapter?: number;
    totalChapters?: number;
    chapterTitle?: string;
    chapterGoal?: string;
    completed?: boolean;
  };
  director_update?: {
    stageTruth?: string;
    offscreenThreads?: string[];
  };
  clocks_upsert?: Array<{
    name: string;
    segments?: number;
    filled_delta?: number;
    filled?: number;
    kind?: ProgressClockKind | string;
    trigger?: string;
    reason?: string;
  }>;
  clocks_remove?: string[];
  scene?: {
    present_npcs?: string[];
    objective?: string;
    facts?: string[];
  };
}

export type WorldGenre =
  | 'fantasy'
  | 'cyberpunk'
  | 'scifi'
  | 'noir'
  | 'wasteland'
  | 'maritime';

export type MoodLightingKey =
  | 'auto'
  | 'off'
  | 'calm'
  | 'firelight'
  | 'neon'
  | 'stealth'
  | 'tense'
  | 'combat'
  | 'starlight';

export type GmStyleKey = 'cinematic' | 'gritty' | 'rich';
export type ThinkingDepth = 'LOW' | 'MEDIUM' | 'HIGH';
export type NarrationPov = 'third' | 'second';

export interface AppSettings {
  schemaVersion?: number;
  selectedModel: GeminiModelId;
  gmStyle: GmStyleKey;
  narrationPov: NarrationPov;
  thinkingDepth: ThinkingDepth;
  autoHighCombat: boolean;
  compactMode: boolean;
  streamEnabled: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  allowSessionTheme: boolean;
  fallbackTheme: string;
  godMode: boolean;
  showActionTray: boolean;
  moodLighting: MoodLightingKey;
  rulesMd: string;
  worldMd: string;
}

export interface RealityBlock {
  reason: string;
  suggested_action?: string;
}

export interface RealityCheckBannerState {
  kind: 'combat' | 'unsafe_rest' | 'absent_npc' | 'empty_ammo' | 'block';
  message: string;
  originalInput: string;
  suggestedAction?: string;
  primaryButtonLabel?: string;
  travelTargetId?: string;
  travelTargetName?: string;
}

export interface ParsedTurnOutput {
  narrative: string;
  pending_roll: PendingRoll | null;
  choices: string[];
  state_deltas: StateDeltas | null;
  shop_offer?: ShopOffer | null;
  block?: RealityBlock | null;
}
