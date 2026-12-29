export type ThemePreference = 'system' | 'light' | 'dark';
export type SendMode = 'sms' | 'shortcut';

export const DEFAULT_SHORTCUT_NAME = 'Text Personal Send';

export interface Contact {
  id: string;
  name: string;
  phone: string;
  notes: string;
  messaged: boolean;
  messagedAt: number | null;
  /**
   * Optional greeting name. Missing on older payloads. Empty / unset means
   * templates that use `<nickname>` fall back to the contact's first name.
   */
  nickname?: string;
  /**
   * Optional per-list message override. When unset, the Text tab uses the
   * live rendered shared template for this person.
   */
  customMessage?: string;
}

/** A named preset list of people, with its own sent/unsent progress. */
export interface PresetList {
  id: string;
  name: string;
  contacts: Contact[];
  createdAt: number;
  /**
   * Contact ids taken out of this list's Text-tab queue. The people stay on
   * the preset list and in All Contacts. Missing on older payloads → [].
   */
  excludedIds: string[];
  /**
   * Contact ids reviewed in Apple Shortcut mode and waiting for a batch send.
   * Missing on older payloads → []. Ignored while `sendMode` is `'sms'`.
   */
  queuedIds: string[];
}

export interface AppData {
  version: 2;
  /** Shared across all lists. */
  template: string;
  placeholder: string;
  lists: PresetList[];
  activeListId: string;
  /**
   * Master all-time contacts collection. People stay here after they are
   * removed from a preset list or a list is deleted. Deduplicated by phone.
   */
  directory: Contact[];
  theme: ThemePreference;
  seenSmsTip: boolean;
  /**
   * How the Text button sends. `'sms'` opens the native Messages compose
   * screen. `'shortcut'` launches an Apple Shortcut. Missing on older
   * payloads → `'sms'`.
   */
  sendMode: SendMode;
  /**
   * Apple Shortcut name used when `sendMode` is `'shortcut'`. Missing on
   * older payloads → `'Text Personal Send'`.
   */
  shortcutName: string;
}

/** Current storage key (v2 format with preset lists). */
export const STORAGE_KEY = 'text-personal:v2';
/** Legacy key (v1 format with a single flat contact list). Kept as a backup after migration. */
export const LEGACY_STORAGE_KEY = 'text-personal:v1';

export const DEFAULT_LIST_NAME = 'My list';

export const DEFAULT_TEMPLATE = `Hi <name>,

I wanted to reach out personally.`;

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Trim a nickname and drop it when blank so older payloads stay compact. */
export function normalizedNickname(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** Copy a contact while setting or clearing the optional nickname. */
export function withNickname<T extends Contact>(contact: T, nickname: unknown): T {
  const next = { ...contact };
  const trimmed = normalizedNickname(nickname);
  if (trimmed) next.nickname = trimmed;
  else delete next.nickname;
  return next;
}

export function newContact(partial?: Partial<Contact>): Contact {
  const contact: Contact = {
    id: newId(),
    name: '',
    phone: '',
    notes: '',
    messaged: false,
    messagedAt: null,
    ...partial,
  };
  return withNickname(contact, partial?.nickname ?? contact.nickname);
}

export function newList(name: string, contacts: Contact[] = []): PresetList {
  return {
    id: newId(),
    name: name.trim() || 'Untitled list',
    contacts,
    createdAt: Date.now(),
    excludedIds: [],
    queuedIds: [],
  };
}

export function emptyData(): AppData {
  const list = newList(DEFAULT_LIST_NAME);
  return {
    version: 2,
    template: DEFAULT_TEMPLATE,
    placeholder: 'name',
    lists: [list],
    activeListId: list.id,
    directory: [],
    theme: 'dark',
    seenSmsTip: false,
    sendMode: 'sms',
    shortcutName: DEFAULT_SHORTCUT_NAME,
  };
}

export function activeList(data: AppData): PresetList {
  return data.lists.find((list) => list.id === data.activeListId) ?? data.lists[0];
}
