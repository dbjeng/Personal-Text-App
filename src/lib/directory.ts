import { normalizePhone } from './sms';
import { pruneExcludedIds } from './lists';
import { newContact, type AppData, type Contact, type PresetList } from './types';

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

function directoryContact(partial: Pick<Contact, 'name' | 'phone' | 'notes'> & { id?: string }): Contact {
  return newContact({
    id: partial.id,
    name: partial.name,
    phone: partial.phone,
    notes: partial.notes,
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
  incoming: Pick<Contact, 'name' | 'phone' | 'notes'>,
): { contact: Contact; changed: boolean } {
  const name = incoming.name.trim();
  const phone = incoming.phone.trim();
  const notes = incoming.notes.trim();
  const next: Contact = {
    ...existing,
    name: name || existing.name,
    phone: phone || existing.phone,
    notes: notes || existing.notes,
    messaged: false,
    messagedAt: null,
  };
  const changed =
    next.name !== existing.name || next.phone !== existing.phone || next.notes !== existing.notes;
  return { contact: next, changed };
}

/**
 * Insert or update directory entries by normalized phone. Existing people are
 * never duplicated. Name, phone, and notes update only when the incoming value
 * is non-empty.
 */
export function upsertDirectory(
  directory: Contact[],
  incoming: Array<Pick<Contact, 'name' | 'phone' | 'notes'> & { id?: string }>,
): { directory: Contact[]; stats: DirectoryUpsertStats } {
  const next = directory.map((contact) => ({ ...contact }));
  const stats: DirectoryUpsertStats = { added: 0, updated: 0, alreadySaved: 0 };

  for (const person of incoming) {
    const name = person.name.trim();
    const phone = person.phone.trim();
    const notes = person.notes.trim();
    if (!name && !phone) continue;

    const index = findByPhone(next, phone);
    if (index === -1) {
      next.push(directoryContact({ id: person.id, name, phone, notes }));
      stats.added += 1;
      continue;
    }

    const { contact, changed } = applyIncoming(next[index], { name, phone, notes });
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
  incoming: Array<Pick<Contact, 'name' | 'phone' | 'notes'> & { id?: string }>,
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
  patch: Pick<Contact, 'name' | 'phone' | 'notes'>,
): AppData {
  const current = data.directory.find((contact) => contact.id === id);
  if (!current) return data;

  const name = patch.name.trim();
  const phone = patch.phone.trim();
  const notes = patch.notes.trim();
  if (!name) return data;

  const oldKey = phoneKey(current.phone);
  const nextDirectory = data.directory.map((contact) =>
    contact.id === id ? { ...contact, name, phone, notes } : contact,
  );

  // If the edited phone now matches someone else, merge into that existing entry.
  const newKey = phoneKey(phone);
  let directory = nextDirectory;
  if (newKey) {
    const duplicate = directory.find(
      (contact) => contact.id !== id && phoneKey(contact.phone) === newKey,
    );
    if (duplicate) {
      const { contact } = applyIncoming(duplicate, { name, phone, notes });
      directory = directory
        .filter((item) => item.id !== id)
        .map((item) => (item.id === duplicate.id ? contact : item));
    }
  }

  const lists = data.lists.map((list) =>
    pruneExcludedIds({
      ...list,
      contacts: list.contacts.map((contact) => {
        const key = phoneKey(contact.phone);
        const matches = oldKey ? key === oldKey : contact.id === id;
        return matches ? { ...contact, name, phone, notes } : contact;
      }),
    }),
  );

  return { ...data, directory, lists };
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
