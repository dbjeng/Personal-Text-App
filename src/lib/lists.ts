import { activeList, newList, type AppData, type Contact, type PresetList } from './types';

export function pendingCount(list: PresetList): number {
  return list.contacts.filter((contact) => !contact.messaged).length;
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
    lists: data.lists.map((list) => (list.id === listId ? { ...list, contacts } : list)),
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

/** Suggest a unique list name based on a desired name. */
export function uniqueListName(data: AppData, desired: string): string {
  const base = desired.trim() || 'Imported list';
  const taken = new Set(data.lists.map((list) => list.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  let n = 2;
  while (taken.has(`${base} (${n})`.toLowerCase())) n += 1;
  return `${base} (${n})`;
}
