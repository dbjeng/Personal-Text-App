import { activeList, newList, type AppData, type Contact, type PresetList } from './types';

function pruneIdList(ids: unknown, valid: Set<string>, blocked?: Set<string>): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const next: string[] = [];
  for (const id of ids) {
    if (typeof id !== 'string' || !valid.has(id) || seen.has(id)) continue;
    if (blocked?.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  return next;
}

/** Keep only unique excluded ids that still belong to someone on the list. */
export function pruneExcludedIds(list: PresetList): PresetList {
  const valid = new Set(list.contacts.map((contact) => contact.id));
  const excludedIds = pruneIdList(list.excludedIds, valid);
  const sent = new Set(
    list.contacts.filter((contact) => contact.messaged).map((contact) => contact.id),
  );
  const queuedIds = pruneIdList(list.queuedIds, valid, new Set([...excludedIds, ...sent]));
  return { ...list, excludedIds, queuedIds };
}

export function excludedIdSet(list: PresetList): Set<string> {
  return new Set(pruneExcludedIds(list).excludedIds);
}

export function isExcluded(list: PresetList, contactId: string): boolean {
  return excludedIdSet(list).has(contactId);
}

export function queuedIdSet(list: PresetList): Set<string> {
  return new Set(pruneExcludedIds(list).queuedIds);
}

/** People still waiting in the Text-tab queue: not sent and not excluded. */
export function pendingContacts(list: PresetList): Contact[] {
  const excluded = excludedIdSet(list);
  return list.contacts.filter((contact) => !contact.messaged && !excluded.has(contact.id));
}

/**
 * People still being reviewed in Apple Shortcut mode: pending and not yet
 * added to the Ready to send batch.
 */
export function reviewContacts(list: PresetList): Contact[] {
  const queued = queuedIdSet(list);
  return pendingContacts(list).filter((contact) => !queued.has(contact.id));
}

/** Queued people in `queuedIds` order, skipping anyone no longer eligible. */
export function queuedContacts(list: PresetList): Contact[] {
  const pruned = pruneExcludedIds(list);
  const byId = new Map(pruned.contacts.map((contact) => [contact.id, contact]));
  return pruned.queuedIds
    .map((id) => byId.get(id))
    .filter((contact): contact is Contact => Boolean(contact));
}

export function pendingCount(list: PresetList): number {
  return pendingContacts(list).length;
}

/** True when every person on the list is either sent or excluded. */
export function queueIsComplete(list: PresetList): boolean {
  return list.contacts.length > 0 && pendingCount(list) === 0;
}

export function switchList(data: AppData, listId: string): AppData {
  if (!data.lists.some((list) => list.id === listId)) return data;
  return { ...data, activeListId: listId };
}

/** Create a new list and make it active. */
export function createList(data: AppData, name: string, contacts: Contact[] = []): AppData {
  const list = newList(name, contacts);
  return { ...data, lists: [...data.lists, list], activeListId: list.id };
}

export function renameList(data: AppData, listId: string, name: string): AppData {
  const trimmed = name.trim();
  if (!trimmed) return data;
  return {
    ...data,
    lists: data.lists.map((list) => (list.id === listId ? { ...list, name: trimmed } : list)),
  };
}

/**
 * Delete a list. If the last remaining list is deleted, a fresh empty
 * "My list" takes its place so there is always one list.
 */
export function deleteList(data: AppData, listId: string): AppData {
  const index = data.lists.findIndex((list) => list.id === listId);
  if (index === -1) return data;
  let lists = data.lists.filter((list) => list.id !== listId);
  if (lists.length === 0) lists = [newList('My list')];
  let activeListId = data.activeListId;
  if (activeListId === listId) {
    const neighbour = lists[Math.min(index, lists.length - 1)];
    activeListId = neighbour.id;
  }
  return { ...data, lists, activeListId };
}

export function setListContacts(data: AppData, listId: string, contacts: Contact[]): AppData {
  return {
    ...data,
    lists: data.lists.map((list) =>
      list.id === listId ? pruneExcludedIds({ ...list, contacts }) : list,
    ),
  };
}

export function setActiveContacts(data: AppData, contacts: Contact[]): AppData {
  return setListContacts(data, activeList(data).id, contacts);
}

export function appendToList(data: AppData, listId: string, contacts: Contact[]): AppData {
  const list = data.lists.find((item) => item.id === listId);
  if (!list) return data;
  return setListContacts(data, listId, [...list.contacts, ...contacts]);
}

function updateList(data: AppData, listId: string, update: (list: PresetList) => PresetList): AppData {
  if (!data.lists.some((list) => list.id === listId)) return data;
  return {
    ...data,
    lists: data.lists.map((list) => (list.id === listId ? pruneExcludedIds(update(list)) : list)),
  };
}

/**
 * Take a person out of this list's queue without removing them from the
 * preset list or All Contacts.
 */
export function excludeContact(data: AppData, listId: string, contactId: string): AppData {
  return updateList(data, listId, (list) => {
    if (!list.contacts.some((contact) => contact.id === contactId)) return list;
    if (list.excludedIds.includes(contactId)) return list;
    return {
      ...list,
      excludedIds: [...list.excludedIds, contactId],
      queuedIds: (list.queuedIds ?? []).filter((id) => id !== contactId),
    };
  });
}

/** Put an excluded person back into the queue as not-yet-sent. */
export function restoreContact(data: AppData, listId: string, contactId: string): AppData {
  return updateList(data, listId, (list) => ({
    ...list,
    excludedIds: list.excludedIds.filter((id) => id !== contactId),
    contacts: list.contacts.map((contact) =>
      contact.id === contactId ? { ...contact, messaged: false, messagedAt: null } : contact,
    ),
  }));
}

/**
 * Add a reviewed person to this list's Ready to send batch.
 * They stay on the list and are not marked sent until the batch is confirmed.
 */
export function queueContact(data: AppData, listId: string, contactId: string): AppData {
  return updateList(data, listId, (list) => {
    const contact = list.contacts.find((item) => item.id === contactId);
    if (!contact || contact.messaged || list.excludedIds.includes(contactId)) return list;
    const queuedIds = list.queuedIds ?? [];
    if (queuedIds.includes(contactId)) return list;
    return { ...list, queuedIds: [...queuedIds, contactId] };
  });
}

/** Put a queued person back into the review queue. */
export function unqueueContact(data: AppData, listId: string, contactId: string): AppData {
  return updateList(data, listId, (list) => ({
    ...list,
    queuedIds: (list.queuedIds ?? []).filter((id) => id !== contactId),
  }));
}

/**
 * Mark every currently queued person as sent and clear the batch.
 * Used after the user confirms that the Shortcut send succeeded.
 */
export function markQueuedSent(data: AppData, listId: string): AppData {
  return updateList(data, listId, (list) => {
    const queued = new Set(list.queuedIds ?? []);
    if (queued.size === 0) return list;
    const now = Date.now();
    return {
      ...list,
      queuedIds: [],
      contacts: list.contacts.map((contact) =>
        queued.has(contact.id) ? { ...contact, messaged: true, messagedAt: now } : contact,
      ),
    };
  });
}

/** Clear sent marks, excluded ids, and queued ids so the list can be worked again. */
export function resetListProgress(data: AppData, listId: string): AppData {
  return updateList(data, listId, (list) => ({
    ...list,
    excludedIds: [],
    queuedIds: [],
    contacts: list.contacts.map((contact) => ({
      ...contact,
      messaged: false,
      messagedAt: null,
    })),
  }));
}

export function resetActiveListProgress(data: AppData): AppData {
  return resetListProgress(data, activeList(data).id);
}

/** Suggest a unique list name based on a desired name. */
export function uniqueListName(data: AppData, desired: string): string {
  const base = desired.trim() || 'Imported list';
  const taken = new Set(data.lists.map((list) => list.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  let n = 2;
  while (taken.has(`${base} (${n})`.toLowerCase())) n += 1;
  return `${base} (${n})`;
}
