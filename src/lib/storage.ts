import { backfillDirectory } from './directory';
import { pruneExcludedIds } from './lists';
import {
  DEFAULT_LIST_NAME,
  DEFAULT_SHORTCUT_NAME,
  DEFAULT_TEMPLATE,
  LEGACY_STORAGE_KEY,
  STORAGE_KEY,
  emptyData,
  newList,
  normalizedNickname,
  type AppData,
  type Contact,
  type PresetList,
  type SendMode,
  type ThemePreference,
} from './types';

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asTheme(value: unknown): ThemePreference {
  if (value === 'light' || value === 'dark' || value === 'system') return value;
  return 'dark';
}

function asSendMode(value: unknown): SendMode {
  if (value === 'sms' || value === 'shortcut') return value;
  return 'sms';
}

function asShortcutName(value: unknown): string {
  return typeof value === 'string' ? value : DEFAULT_SHORTCUT_NAME;
}

function asContact(value: unknown): Contact | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const name = asString(record.name);
  const phone = asString(record.phone);
  const id = asString(record.id) || crypto.randomUUID();
  if (!name && !phone) return null;
  const contact: Contact = {
    id,
    name,
    phone,
    notes: asString(record.notes),
    messaged: asBoolean(record.messaged),
    messagedAt: typeof record.messagedAt === 'number' ? record.messagedAt : null,
  };
  if (typeof record.customMessage === 'string') {
    contact.customMessage = record.customMessage;
  }
  const nickname = normalizedNickname(record.nickname);
  if (nickname) contact.nickname = nickname;
  return contact;
}

function asContacts(value: unknown): Contact[] {
  return Array.isArray(value)
    ? value.map(asContact).filter((c): c is Contact => c !== null)
    : [];
}

function asIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is string => typeof id === 'string' && id.length > 0);
}

function asList(value: unknown): PresetList | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  return pruneExcludedIds({
    id: asString(record.id) || crypto.randomUUID(),
    name: asString(record.name).trim() || 'Untitled list',
    contacts: asContacts(record.contacts),
    createdAt: typeof record.createdAt === 'number' ? record.createdAt : Date.now(),
    excludedIds: asIdList(record.excludedIds),
    queuedIds: asIdList(record.queuedIds),
  });
}

function parseJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Parse v2 data. Returns null if it is not a usable v2 payload. */
export function parseV2(raw: string | null): AppData | null {
  const parsed = parseJson(raw);
  if (!parsed || !Array.isArray(parsed.lists)) return null;
  let lists = parsed.lists.map(asList).filter((l): l is PresetList => l !== null);
  if (lists.length === 0) lists = [newList(DEFAULT_LIST_NAME)];
  const wanted = asString(parsed.activeListId);
  const activeListId = lists.some((list) => list.id === wanted) ? wanted : lists[0].id;
  const storedDirectory = Array.isArray(parsed.directory) ? asContacts(parsed.directory) : null;
  const directory =
    storedDirectory === null
      ? backfillDirectory(lists)
      : backfillDirectory(lists, storedDirectory);
  return {
    version: 2,
    template: asString(parsed.template, DEFAULT_TEMPLATE) || DEFAULT_TEMPLATE,
    placeholder: asString(parsed.placeholder, 'name') || 'name',
    lists,
    activeListId,
    directory,
    theme: asTheme(parsed.theme),
    seenSmsTip: asBoolean(parsed.seenSmsTip),
    sendMode: asSendMode(parsed.sendMode),
    shortcutName: asShortcutName(parsed.shortcutName),
  };
}

/** Convert legacy v1 data (single flat contact list) into v2 with one default list. */
export function migrateV1(raw: string | null): AppData | null {
  const parsed = parseJson(raw);
  if (!parsed) return null;
  const list = newList(DEFAULT_LIST_NAME, asContacts(parsed.contacts));
  return {
    version: 2,
    template: asString(parsed.template, DEFAULT_TEMPLATE) || DEFAULT_TEMPLATE,
    placeholder: asString(parsed.placeholder, 'name') || 'name',
    lists: [list],
    activeListId: list.id,
    directory: backfillDirectory([list]),
    theme: asTheme(parsed.theme),
    seenSmsTip: asBoolean(parsed.seenSmsTip),
    sendMode: 'sms',
    shortcutName: DEFAULT_SHORTCUT_NAME,
  };
}

export interface LoadResult {
  data: AppData;
  migratedFromV1: boolean;
}

export function resolveStoredData(v2raw: string | null, v1raw: string | null): LoadResult {
  const v2 = parseV2(v2raw);
  if (v2) return { data: v2, migratedFromV1: false };
  const migrated = migrateV1(v1raw);
  if (migrated) return { data: migrated, migratedFromV1: true };
  return { data: emptyData(), migratedFromV1: false };
}

export function loadData(): AppData {
  try {
    const result = resolveStoredData(
      localStorage.getItem(STORAGE_KEY),
      localStorage.getItem(LEGACY_STORAGE_KEY),
    );
    if (result.migratedFromV1) {
      // Persist the migrated copy. The v1 key is left untouched as a backup.
      localStorage.setItem(STORAGE_KEY, JSON.stringify(result.data));
    }
    return result.data;
  } catch {
    return emptyData();
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage may be full or unavailable (private mode); keep running in memory.
  }
}
