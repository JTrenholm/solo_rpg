import { defaultSettings, MODEL_OPTIONS, THEME_PRESETS } from './defaults';
import { ensureCampaignFields } from './rpgEngine';
import {
  CURRENT_SCHEMA_VERSION,
  type AppSettings,
  type Campaign,
  type GeminiModelId,
  type MoodLightingKey,
  type ThemePalette,
} from './types';
import { ensureWcagThemePalette, inferWorldTheme } from './worldAtmosphere';

const SETTINGS_KEY = 'solo_rpg_engine_settings_v2';
const SELECTED_MODEL_KEY = 'solo_rpg_selected_model';
const GEMINI_API_KEY_STORAGE = 'solo_rpg_gemini_api_key';
const DB_NAME = 'SoloRpgEngineDB_v1';
const STORE_NAME = 'slots';
export const MAX_SLOTS = 3;

const VALID_MODELS: GeminiModelId[] = MODEL_OPTIONS.map((m) => m.id);

export function loadApiKey(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return String(localStorage.getItem(GEMINI_API_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function saveApiKey(apiKey: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const trimmed = String(apiKey || '').trim();
    if (!trimmed) {
      localStorage.removeItem(GEMINI_API_KEY_STORAGE);
    } else {
      localStorage.setItem(GEMINI_API_KEY_STORAGE, trimmed);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearApiKey(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(GEMINI_API_KEY_STORAGE);
  } catch {
    // ignore storage errors
  }
}

export function hasApiKey(): boolean {
  return loadApiKey().length > 0;
}

export function loadSelectedModel(): GeminiModelId {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = String(localStorage.getItem(SELECTED_MODEL_KEY) || '').trim() as GeminiModelId;
      if (VALID_MODELS.includes(saved)) return saved;
    }
  } catch {
    // ignore
  }
  return 'gemini-4-hydrogen';
}

export function saveSelectedModel(model: GeminiModelId): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (VALID_MODELS.includes(model)) {
      localStorage.setItem(SELECTED_MODEL_KEY, model);
    }
  } catch {
    // ignore
  }
}

const VALID_MOODS: MoodLightingKey[] = [
  'auto',
  'off',
  'calm',
  'firelight',
  'neon',
  'stealth',
  'tense',
  'combat',
  'starlight',
];

export function loadSettings(): AppSettings {
  const def = defaultSettings();
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SETTINGS_KEY) : null;
    const standaloneModel = loadSelectedModel();
    if (!raw) return { ...def, selectedModel: standaloneModel };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const resolvedModel: GeminiModelId =
      parsed.selectedModel && VALID_MODELS.includes(parsed.selectedModel)
        ? parsed.selectedModel
        : standaloneModel;

    return {
      ...def,
      ...parsed,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      selectedModel: resolvedModel,
      gmStyle:
        parsed.gmStyle && ['cinematic', 'gritty', 'rich'].includes(parsed.gmStyle)
          ? parsed.gmStyle
          : def.gmStyle,
      narrationPov:
        parsed.narrationPov === 'third' || parsed.narrationPov === 'second'
          ? parsed.narrationPov
          : def.narrationPov,
      thinkingDepth:
        parsed.thinkingDepth && ['LOW', 'MEDIUM', 'HIGH'].includes(parsed.thinkingDepth)
          ? parsed.thinkingDepth
          : def.thinkingDepth,
      godMode: typeof parsed.godMode === 'boolean' ? parsed.godMode : def.godMode,
      showActionTray:
        typeof parsed.showActionTray === 'boolean' ? parsed.showActionTray : def.showActionTray,
      moodLighting:
        parsed.moodLighting && VALID_MOODS.includes(parsed.moodLighting)
          ? parsed.moodLighting
          : def.moodLighting,
    };
  } catch {
    return def;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    const payload: AppSettings = {
      ...settings,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload));
    saveSelectedModel(payload.selectedModel);
  } catch {
    // ignore storage quota error
  }
}

export function resolveActivePalette(
  palette: ThemePalette | null,
  settings: AppSettings,
  worldMd?: string,
  worldName?: string
): ThemePalette {
  const fallback = THEME_PRESETS[settings.fallbackTheme] || THEME_PRESETS.universal;
  if (!settings.allowSessionTheme) {
    return fallback;
  }
  if (palette && palette.bg && palette.accent) {
    return ensureWcagThemePalette(palette, fallback);
  }
  if (worldMd || worldName) {
    return inferWorldTheme(worldMd || '', worldName || '');
  }
  return fallback;
}

export function applyTheme(
  palette: ThemePalette | null,
  settings: AppSettings,
  worldMd?: string,
  worldName?: string
): void {
  const fallback = THEME_PRESETS[settings.fallbackTheme] || THEME_PRESETS.universal;
  const p = resolveActivePalette(palette, settings, worldMd, worldName);
  const root = document.documentElement.style;
  root.setProperty('--bg', p.bg || fallback.bg);
  root.setProperty('--surface', p.surface || fallback.surface);
  root.setProperty('--surface-alt', p.surfaceAlt || fallback.surfaceAlt);
  root.setProperty('--surface-elev', p.surfaceElev || fallback.surfaceElev);
  root.setProperty('--text', p.text || fallback.text);
  root.setProperty('--muted', p.muted || fallback.muted);
  root.setProperty('--accent', p.accent || fallback.accent);
  root.setProperty('--accent-2', p.accent2 || fallback.accent2);
  root.setProperty('--danger', p.danger || fallback.danger);
  root.setProperty('--success', p.success || fallback.success);
  root.setProperty('--border', p.border || fallback.border);

  // Dynamic font-family customization per campaign manifest fontStyle
  if (p.fontStyle === 'serif') {
    root.setProperty('--font-sans', '"Fraunces", Georgia, "Times New Roman", serif');
    root.setProperty('--font-display', '"Fraunces", Georgia, serif');
  } else if (p.fontStyle === 'mono') {
    root.setProperty('--font-sans', '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace');
    root.setProperty('--font-display', '"JetBrains Mono", ui-monospace, monospace');
  } else {
    root.setProperty('--font-sans', '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif');
    root.setProperty('--font-display', '"Fraunces", Georgia, serif');
  }

  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', p.bg || fallback.bg);
}

export interface FullBackupPayload {
  schemaVersion: number;
  type: 'solo_rpg_full_backup';
  exportedAt: string;
  settings: Partial<AppSettings>;
  slots: Campaign[];
}

export interface BackupValidationResult {
  ok: boolean;
  kind?: 'full' | 'single';
  error?: string;
  settings?: Partial<AppSettings>;
  slots?: Campaign[];
  singleCampaign?: Campaign;
}

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Save file must be a valid JSON object.' };
  }
  const obj = raw as Record<string, unknown>;

  if (obj.type === 'solo_rpg_full_backup' && Array.isArray(obj.slots)) {
    const validSlots: Campaign[] = [];
    for (const s of obj.slots) {
      if (s && typeof s === 'object' && 'character' in s && 'chat' in s) {
        const migrated = ensureCampaignFields({
          ...(s as Campaign),
          schemaVersion: CURRENT_SCHEMA_VERSION,
        });
        if (migrated.slotId >= 1 && migrated.slotId <= MAX_SLOTS) {
          validSlots.push(migrated);
        }
      }
    }
    if (validSlots.length === 0) {
      return { ok: false, error: 'Backup contains no valid campaign slots.' };
    }
    return {
      ok: true,
      kind: 'full',
      settings: obj.settings && typeof obj.settings === 'object' ? (obj.settings as Partial<AppSettings>) : undefined,
      slots: validSlots,
    };
  }

  if (obj.character && typeof obj.character === 'object' && Array.isArray(obj.chat)) {
    const migrated = ensureCampaignFields({
      ...(obj as unknown as Campaign),
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
    return { ok: true, kind: 'single', singleCampaign: migrated };
  }

  return {
    ok: false,
    error: 'Unrecognized save format. Expected a Solo Engine .json backup or campaign slot file.',
  };
}

class CampaignDB {
  private db: IDBDatabase | null = null;

  async init(): Promise<void> {
    if (this.db || typeof window === 'undefined' || !window.indexedDB) return;
    await new Promise<void>((resolve) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = (e.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slotId' });
        }
      };
      req.onsuccess = (e) => {
        this.db = (e.target as IDBOpenDBRequest).result;
        resolve();
      };
      req.onerror = () => resolve();
    });
  }

  async getAll(): Promise<Campaign[]> {
    await this.init();
    if (!this.db) {
      const arr: Campaign[] = [];
      for (let i = 1; i <= MAX_SLOTS; i++) {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(`solo_rpg_slot_${i}`) : null;
        if (raw) {
          try {
            arr.push(ensureCampaignFields(JSON.parse(raw) as Campaign));
          } catch {
            // ignore corrupted slot
          }
        }
      }
      return arr;
    }
    return new Promise((resolve) => {
      const tx = this.db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as Campaign[];
        resolve(rows.map((r) => ensureCampaignFields(r)));
      };
      req.onerror = () => resolve([]);
    });
  }

  async put(record: Campaign): Promise<void> {
    await this.init();
    const toSave: Campaign = {
      ...ensureCampaignFields(record),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: Date.now(),
    };
    if (!this.db) {
      try {
        localStorage.setItem(`solo_rpg_slot_${record.slotId}`, JSON.stringify(toSave));
      } catch {
        // ignore quota error in fallback
      }
      return;
    }
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(toSave);
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e);
    });
  }

  async remove(slotId: number): Promise<void> {
    await this.init();
    if (!this.db) {
      try {
        localStorage.removeItem(`solo_rpg_slot_${slotId}`);
      } catch {
        // ignore
      }
      return;
    }
    return new Promise((resolve) => {
      const tx = this.db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async clearAll(): Promise<void> {
    await this.init();
    for (let i = 1; i <= MAX_SLOTS; i++) {
      try {
        localStorage.removeItem(`solo_rpg_slot_${i}`);
      } catch {
        // ignore
      }
    }
    if (!this.db) return;
    return new Promise((resolve) => {
      const tx = this.db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }
}

export const campaignDB = new CampaignDB();

export async function buildEmergencyBackupPayload(): Promise<FullBackupPayload> {
  const settings = loadSettings();
  let slots: Campaign[] = [];
  try {
    slots = await campaignDB.getAll();
  } catch {
    slots = [];
  }
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    type: 'solo_rpg_full_backup',
    exportedAt: new Date().toISOString(),
    settings,
    slots,
  };
}

let audioCtx: AudioContext | null = null;
export function playSound(type: 'dice' | 'crit' | 'fail' | 'ping', enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'dice') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === 'crit') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (type === 'fail') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'ping') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.setValueAtTime(980, now + 0.06);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.16);
    }
  } catch {
    // ignore audio block
  }
}

export function vibrate(pattern: number | number[], enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined') return;
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {
    // ignore
  }
}
