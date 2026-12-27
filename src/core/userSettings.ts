export type SidebarClickMode = 'double' | 'single';
export type ModuleViewMode = 'inline' | 'modal';
export type AutoSyncIntervalSec = 3 | 5 | 10;

export interface UserSettings {
  sidebarClickMode: SidebarClickMode;
  moduleViewMode: ModuleViewMode;
  autoSyncDefault: boolean;
  autoSyncIntervalSec: AutoSyncIntervalSec;
  verifyFlashDefault: boolean;
  midiMonitorEnabled: boolean;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  sidebarClickMode: 'double',
  moduleViewMode: 'inline',
  autoSyncDefault: false,
  autoSyncIntervalSec: 5,
  verifyFlashDefault: true,
  midiMonitorEnabled: false,
};

const STORAGE_KEY = 'gr55-studio:settings:v1';
const VALID_INTERVALS = new Set<number>([3, 5, 10]);

export function sanitizeUserSettings(raw: unknown): UserSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_USER_SETTINGS };
  const obj = raw as Record<string, unknown>;

  const sidebarClickMode: SidebarClickMode =
    obj.sidebarClickMode === 'single' || obj.sidebarClickMode === 'double'
      ? obj.sidebarClickMode
      : DEFAULT_USER_SETTINGS.sidebarClickMode;
  const moduleViewMode: ModuleViewMode =
    obj.moduleViewMode === 'modal' || obj.moduleViewMode === 'inline'
      ? obj.moduleViewMode
      : DEFAULT_USER_SETTINGS.moduleViewMode;
  const autoSyncIntervalSec: AutoSyncIntervalSec =
    typeof obj.autoSyncIntervalSec === 'number' && VALID_INTERVALS.has(obj.autoSyncIntervalSec)
      ? (obj.autoSyncIntervalSec as AutoSyncIntervalSec)
      : DEFAULT_USER_SETTINGS.autoSyncIntervalSec;

  return {
    sidebarClickMode,
    moduleViewMode,
    autoSyncDefault:
      typeof obj.autoSyncDefault === 'boolean'
        ? obj.autoSyncDefault
        : DEFAULT_USER_SETTINGS.autoSyncDefault,
    autoSyncIntervalSec,
    verifyFlashDefault:
      typeof obj.verifyFlashDefault === 'boolean'
        ? obj.verifyFlashDefault
        : DEFAULT_USER_SETTINGS.verifyFlashDefault,
    midiMonitorEnabled:
      typeof obj.midiMonitorEnabled === 'boolean'
        ? obj.midiMonitorEnabled
        : DEFAULT_USER_SETTINGS.midiMonitorEnabled,
  };
}

export function loadUserSettings(): UserSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_USER_SETTINGS };
    return sanitizeUserSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}
