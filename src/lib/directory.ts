import { normalizePhone } from './sms';
import { pruneExcludedIds } from './lists';
import {
  newContact,
  normalizedNickname,
  withNickname,
  type AppData,
  type Contact,
  type PresetList,
} from './types';

type DirectoryFields = Pick<Contact, 'name' | 'phone' | 'notes'> & {
  id?: string;
  nickname?: string;
};

export interface DirectoryUpsertStats {
  added: number;
  updated: number;
  alreadySaved: number;
}

export interface DirectoryImportResult {
  data: AppData;
  stats: DirectoryUpsertStats;
}

export interface AddToListResult {
  data: AppData;
  added: number;
  skipped: number;
}

/**
 * Stable identity for a phone number. Uses the app's `normalizePhone` helper,
 * then compares digits so `+1 415 555 0142` and `(415) 555-0142` match.
 */
export function phoneKey(phone: string): string {
  const normalized = normalizePhone(phone);
  if (!normalized) return '';
  const digits = normalized.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return digits.slice(1);
  return digits;
}

function directoryContact(partial: DirectoryFields): Contact {
  return newContact({
    id: partial.id,
    name: partial.name,
    phone: partial.phone,
    notes: partial.notes,
    nickname: partial.nickname,
    messaged: false,
    messagedAt: null,
  });
}

function findByPhone(directory: Contact[], phone: string): number {
  const key = phoneKey(phone);
  if (!key) return -1;
  return directory.findIndex((contact) => phoneKey(contact.phone) === key);
}

function applyIncoming(
  existing: Contact,
  incoming: Pick<Contact, 'name' | 'phone' | 'notes'> & { nickname?: string },
): { contact: Contact; changed: boolean } {
  const name = incoming.name.trim();
  const phone = incoming.phone.trim();
  const notes = incoming.notes.trim();
  const nickname = normalizedNickname(incoming.nickname);
  const next = withNickname(
    {
      ...existing,
      name: name || existing.name,
      phone: phone || existing.phone,
      notes: notes || existing.notes,
      messaged: false,
      messagedAt: null,
    },
    nickname || existing.nickname,
  );
  const changed =
    next.name !== existing.name ||
    next.phone !== existing.phone ||
    next.notes !== existing.notes ||
    (next.nickname ?? '') !== (existing.nickname ?? '');
  return { contact: next, changed };
}

/**
 * Insert or update directory entries by normalized phone. Existing people are
 * never duplicated. Name, phone, notes, and nickname update only when the
 * incoming value is non-empty, so a re-import without a nickname keeps the
 * saved one.
 */
export function upsertDirectory(
  directory: Contact[],
  incoming: DirectoryFields[],
): { directory: Contact[]; stats: DirectoryUpsertStats } {
  const next = directory.map((contact) => ({ ...contact }));
  const stats: DirectoryUpsertStats = { added: 0, updated: 0, alreadySaved: 0 };

  for (const person of incoming) {
    const name = person.name.trim();
    const phone = person.phone.trim();
    const notes = person.notes.trim();
    const nickname = normalizedNickname(person.nickname);
    if (!name && !phone) continue;

    const index = findByPhone(next, phone);
    if (index === -1) {
      next.push(directoryContact({ id: person.id, name, phone, notes, nickname }));
      stats.added += 1;
      continue;
    }

    const { contact, changed } = applyIncoming(next[index], { name, phone, notes, nickname });
    next[index] = contact;
    if (changed) stats.updated += 1;
    else stats.alreadySaved += 1;
  }

  return { directory: next, stats };
}

/** Collect every contact currently stored on any preset list, first-seen order. */
export function contactsFromLists(lists: PresetList[]): Contact[] {
  const collected: Contact[] = [];
  for (const list of lists) {
    for (const contact of list.contacts) collected.push(contact);
  }
  return collected;
}

/**
 * Build a directory from preset lists, optionally merging an existing directory
 * first so all-time people who are no longer on a list are kept.
 */
export function backfillDirectory(lists: PresetList[], existing: Contact[] = []): Contact[] {
  return upsertDirectory(existing, contactsFromLists(lists)).directory;
}

export function upsertAppDirectory(
  data: AppData,
  incoming: DirectoryFields[],
): DirectoryImportResult {
  const { directory, stats } = upsertDirectory(data.directory, incoming);
  return { data: { ...data, directory }, stats };
}

export function formatDirectoryImportSummary(stats: DirectoryUpsertStats): string {
  const parts: string[] = [];
  if (stats.added > 0) {
    parts.push(
      `${stats.added} new ${stats.added === 1 ? 'contact was' : 'contacts were'} added`,
    );
  }
  const already = stats.alreadySaved + stats.updated;
  if (already > 0) {
    const updatedBit =
      stats.updated > 0
        ? ` (${stats.updated} updated)`
        : '';
    parts.push(
      `${already} existing ${already === 1 ? 'contact was' : 'contacts were'} already saved${updatedBit}`,
    );
  }
  if (parts.length === 0) return 'No contacts were imported. No duplicates were created.';
  return `${parts.join('. ')}. No duplicates were created.`;
}

function listHasPhone(list: PresetList, phone: string): boolean {
  const key = phoneKey(phone);
  if (!key) return false;
  return list.contacts.some((contact) => phoneKey(contact.phone) === key);
}

function listHasNamelessMatch(list: PresetList, person: Contact): boolean {
  if (phoneKey(person.phone)) return false;
  const name = person.name.trim().toLowerCase();
  if (!name) return false;
  return list.contacts.some(
    (contact) => !phoneKey(contact.phone) && contact.name.trim().toLowerCase() === name,
  );
}

/** Copy directory people onto a preset list, skipping anyone already on that list. */
export function addDirectoryContactsToList(
  data: AppData,
  listId: string,
  contactIds: string[],
): AddToListResult {
  const list = data.lists.find((item) => item.id === listId);
  if (!list) return { data, added: 0, skipped: 0 };

  const wanted = new Set(contactIds);
  const selected = data.directory.filter((contact) => wanted.has(contact.id));
  const additions: Contact[] = [];
  let skipped = 0;
  const pending = { ...list, contacts: [...list.contacts] };

  for (const person of selected) {
    if (listHasPhone(pending, person.phone) || listHasNamelessMatch(pending, person)) {
      skipped += 1;
      continue;
    }
    const copy = newContact({
      name: person.name,
      phone: person.phone,
      notes: person.notes,
      nickname: person.nickname,
    });
    additions.push(copy);
    pending.contacts.push(copy);
  }

  if (additions.length === 0) return { data, added: 0, skipped };

  return {
    data: {
      ...data,
      lists: data.lists.map((item) =>
        item.id === listId ? { ...item, contacts: [...item.contacts, ...additions] } : item,
      ),
    },
    added: additions.length,
    skipped,
  };
}

/** Skip people already on the target list (by phone). Incoming order is kept. */
export function contactsNotAlreadyOnList(
  list: PresetList,
  incoming: Contact[],
): { toAdd: Contact[]; skipped: number } {
  const toAdd: Contact[] = [];
  let skipped = 0;
  const pending = { ...list, contacts: [...list.contacts] };
  for (const person of incoming) {
    if (listHasPhone(pending, person.phone) || listHasNamelessMatch(pending, person)) {
      skipped += 1;
      continue;
    }
    toAdd.push(person);
    pending.contacts.push(person);
  }
  return { toAdd, skipped };
}

export function updateDirectoryContact(
  data: AppData,
  id: string,
  patch: Pick<Contact, 'name' | 'phone' | 'notes'> & { nickname?: string },
): AppData {
  const current = data.directory.find((contact) => contact.id === id);
  if (!current) return data;

  const name = patch.name.trim();
  const phone = patch.phone.trim();
  const notes = patch.notes.trim();
  const nickname = patch.nickname !== undefined ? patch.nickname : (current.nickname ?? '');
  if (!name) return data;

  const oldKey = phoneKey(current.phone);
  const nextDirectory = data.directory.map((contact) =>
    contact.id === id ? withNickname({ ...contact, name, phone, notes }, nickname) : contact,
  );

  // If the edited phone now matches someone else, merge into that existing entry.
  const newKey = phoneKey(phone);
  let directory = nextDirectory;
  if (newKey) {
    const duplicate = directory.find(
      (contact) => contact.id !== id && phoneKey(contact.phone) === newKey,
    );
    if (duplicate) {
      const { contact } = applyIncoming(duplicate, { name, phone, notes, nickname });
      directory = directory
        .filter((item) => item.id !== id)
        .map((item) =>
          item.id === duplicate.id ? withNickname(contact, nickname || contact.nickname) : item,
        );
    }
  }

  const lists = data.lists.map((list) =>
    pruneExcludedIds({
      ...list,
      contacts: list.contacts.map((contact) => {
        const key = phoneKey(contact.phone);
        const matches = oldKey ? key === oldKey : contact.id === id;
        return matches ? withNickname({ ...contact, name, phone, notes }, nickname) : contact;
      }),
    }),
  );

  return { ...data, directory, lists };
}

/**
 * Write a nickname onto the matching All Contacts row after a list-contact
 * edit. Unlike import upsert, an empty nickname here clears the saved value.
 */
export function setDirectoryNickname(
  data: AppData,
  person: Pick<Contact, 'name' | 'phone'> & { nickname?: string },
): AppData {
  const key = phoneKey(person.phone);
  const nameKey = person.name.trim().toLowerCase();
  return {
    ...data,
    directory: data.directory.map((contact) => {
      const matches = key
        ? phoneKey(contact.phone) === key
        : !phoneKey(contact.phone) && contact.name.trim().toLowerCase() === nameKey;
      return matches ? withNickname(contact, person.nickname) : contact;
    }),
  };
}

export function removeDirectoryContact(data: AppData, id: string): AppData {
  const current = data.directory.find((contact) => contact.id === id);
  if (!current) return data;
  const key = phoneKey(current.phone);
  return {
    ...data,
    directory: data.directory.filter((contact) => contact.id !== id),
    lists: data.lists.map((list) =>
      pruneExcludedIds({
        ...list,
        contacts: list.contacts.filter((contact) => {
          if (key) return phoneKey(contact.phone) !== key;
          return contact.name.trim().toLowerCase() !== current.name.trim().toLowerCase();
        }),
      }),
    ),
  };
}

export function directorySorted(directory: Contact[]): Contact[] {
  return [...directory].sort((a, b) => {
    const name = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    if (name !== 0) return name;
    return a.phone.localeCompare(b.phone);
  });
}
