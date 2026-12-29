import { useMemo, useState } from 'react';
import { directorySorted } from '../lib/directory';
import { contactsToCsv } from '../lib/csv';
import { avatarColor, formatContactLabel, initials } from '../lib/format';
import { formatPhoneDisplay, phoneDigitCount } from '../lib/sms';
import type { Contact, PresetList } from '../lib/types';
import { IconClose, IconPlus } from './Icons';

type Draft = {
  id: string | null;
  name: string;
  phone: string;
  notes: string;
  nickname: string;
};

type AddTarget =
  | { kind: 'list'; listId: string }
  | { kind: 'new'; name: string };

type Props = {
  directory: Contact[];
  lists: PresetList[];
  activeListId: string;
  currentListName: string;
  importMessage: string | null;
  onDismissImportMessage: () => void;
  onAdd: (person: Pick<Contact, 'name' | 'phone' | 'notes' | 'nickname'>) => void;
  onEdit: (id: string, person: Pick<Contact, 'name' | 'phone' | 'notes' | 'nickname'>) => void;
  onDelete: (id: string) => void;
  onAddToList: (contactIds: string[], target: AddTarget) => string;
  onImportClick: () => void;
};

const emptyDraft = (): Draft => ({ id: null, name: '', phone: '', notes: '', nickname: '' });

export function AllContacts({
  directory,
  lists,
  activeListId,
  currentListName,
  importMessage,
  onDismissImportMessage,
  onAdd,
  onEdit,
  onDelete,
  onAddToList,
  onImportClick,
}: Props) {
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pickingFor, setPickingFor] = useState<string[] | null>(null);
  const [targetKind, setTargetKind] = useState<'current' | 'other' | 'new'>('current');
  const [otherListId, setOtherListId] = useState(activeListId);
  const [newListName, setNewListName] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  const sorted = useMemo(() => directorySorted(directory), [directory]);
  const filtered = sorted.filter((contact) => {
    const haystack = `${contact.name} ${contact.nickname ?? ''} ${contact.phone} ${contact.notes}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  const otherLists = lists.filter((list) => list.id !== activeListId);
  const selectedCount = selected.size;
  const draftNameMissing = draft !== null && draft.name.trim() === '';
  const draftPhoneShort =
    draft !== null && draft.phone.trim() !== '' && phoneDigitCount(draft.phone) < 7;

  function toggleSelected(id: string) {
    setConfirmId(null);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openPicker(ids: string[]) {
    if (ids.length === 0) return;
    setTargetKind('current');
    setOtherListId(otherLists[0]?.id ?? activeListId);
    setNewListName('');
    setPickingFor(ids);
  }

  function confirmAdd() {
    if (!pickingFor) return;
    let target: AddTarget;
    if (targetKind === 'new') {
      const name = newListName.trim();
      if (!name) return;
      target = { kind: 'new', name };
    } else if (targetKind === 'other') {
      target = { kind: 'list', listId: otherListId };
    } else {
      target = { kind: 'list', listId: activeListId };
    }
    const message = onAddToList(pickingFor, target);
    setStatus(message);
    setPickingFor(null);
    setSelected(new Set());
  }

  function saveDraft() {
    if (!draft) return;
    const name = draft.name.trim();
    const phone = draft.phone.trim();
    const notes = draft.notes.trim();
    const nickname = draft.nickname.trim();
    if (!name) return;
    if (draft.id) onEdit(draft.id, { name, phone, notes, nickname });
    else onAdd({ name, phone, notes, nickname });
    setDraft(null);
  }

  function exportCsv() {
    const csv = contactsToCsv(sorted);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'All Contacts.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const canConfirmAdd =
    pickingFor !== null &&
    (targetKind === 'current' ||
      (targetKind === 'other' && Boolean(otherListId)) ||
      (targetKind === 'new' && newListName.trim() !== ''));

  return (
    <>
      <div className="toolbar-stack">
        <button type="button" className="button button-primary" onClick={() => setDraft(emptyDraft())}>
          <IconPlus className="button-icon" />
          Add person
        </button>
        <div className="toolbar">
          <button type="button" className="button button-secondary" onClick={onImportClick}>
            Import CSV / .vcf
          </button>
          {directory.length > 0 ? (
            <button type="button" className="button button-secondary" onClick={exportCsv}>
              Export
            </button>
          ) : null}
        </div>
        <p className="field-hint import-tip">
          Import an iPhone All Contacts.vcf or a CSV. New people are added; people already saved are updated. Re-importing never creates duplicates.
        </p>
      </div>

      {importMessage ? (
        <div className="banner banner-success" role="status">
          {importMessage}
          <button type="button" className="text-button" onClick={onDismissImportMessage}>
            Dismiss
          </button>
        </div>
      ) : null}

      {status ? (
        <div className="banner" role="status">
          {status}
          <button type="button" className="text-button" onClick={() => setStatus(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      {directory.length > 0 ? (
        <label className="field">
          <span className="visually-hidden">Search all contacts</span>
          <input
            className="input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, nickname, number, or notes"
          />
        </label>
      ) : null}

      {filtered.length === 0 && directory.length > 0 ? (
        <p className="empty-copy">No one matches that search.</p>
      ) : null}

      {directory.length === 0 ? (
        <div className="empty-card">
          <p>
            All Contacts is empty. Import a CSV or iPhone .vcf, or add someone here.
            People you add to any list are saved here too, and they stay after a list is deleted.
          </p>
        </div>
      ) : (
        <ul className={`people-list${selectedCount > 0 ? ' people-list-selecting' : ''}`}>
          {filtered.map((contact) => {
            const isSelected = selected.has(contact.id);
            return (
              <li key={contact.id} className={isSelected ? 'person-row is-selected' : 'person-row'}>
                <label className="person-select">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelected(contact.id)}
                    aria-label={`Select ${contact.name || 'contact'}`}
                  />
                </label>
                <span
                  className="avatar"
                  style={{ background: avatarColor(contact.id + contact.name) }}
                  aria-hidden="true"
                >
                  {initials(contact.name)}
                </span>
                <div className="person-copy">
                  <div className="person-name">{formatContactLabel(contact.name, contact.nickname)}</div>
                  <div className="person-meta">
                    {contact.phone ? formatPhoneDisplay(contact.phone) : 'No phone number'}
                  </div>
                  {contact.notes ? <div className="person-notes">{contact.notes}</div> : null}
                </div>
                <div className="person-actions">
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => openPicker([contact.id])}
                  >
                    Add to list
                  </button>
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => {
                      setConfirmId(null);
                      setDraft({
                        id: contact.id,
                        name: contact.name,
                        phone: contact.phone,
                        notes: contact.notes,
                        nickname: contact.nickname ?? '',
                      });
                    }}
                  >
                    Edit
                  </button>
                  {confirmId === contact.id ? (
                    <button
                      type="button"
                      className="button button-danger"
                      onClick={() => {
                        onDelete(contact.id);
                        setConfirmId(null);
                        setSelected((current) => {
                          const next = new Set(current);
                          next.delete(contact.id);
                          return next;
                        });
                      }}
                    >
                      Confirm delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button button-ghost"
                      onClick={() => setConfirmId(contact.id)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selectedCount > 0 ? (
        <div className="select-bar" role="region" aria-label="Selected contacts">
          <span>
            {selectedCount} selected
          </span>
          <button type="button" className="button button-primary" onClick={() => openPicker([...selected])}>
            Add to list
          </button>
          <button type="button" className="button button-secondary" onClick={() => setSelected(new Set())}>
            Clear
          </button>
        </div>
      ) : null}

      {pickingFor ? (
        <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="add-to-list-title">
          <div className="sheet-card sheet-scroll">
            <header className="sheet-header">
              <h2 id="add-to-list-title">Add to list</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setPickingFor(null)}
                aria-label="Close"
              >
                <IconClose className="icon-24" />
              </button>
            </header>
            <p className="field-hint">
              {pickingFor.length} {pickingFor.length === 1 ? 'person' : 'people'} will be added.
              Anyone already on the target list is skipped.
            </p>
            <label className={targetKind === 'current' ? 'choice is-active' : 'choice'}>
              <input
                type="radio"
                name="add-target"
                checked={targetKind === 'current'}
                onChange={() => setTargetKind('current')}
              />
              <span>Current list ({currentListName})</span>
            </label>
            {otherLists.length > 0 ? (
              <label className={targetKind === 'other' ? 'choice is-active' : 'choice'}>
                <input
                  type="radio"
                  name="add-target"
                  checked={targetKind === 'other'}
                  onChange={() => setTargetKind('other')}
                />
                <span>Another existing list</span>
              </label>
            ) : null}
            {targetKind === 'other' ? (
              <label className="field">
                <span className="field-label">List</span>
                <select
                  className="input select"
                  value={otherListId}
                  onChange={(event) => setOtherListId(event.target.value)}
                >
                  {otherLists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className={targetKind === 'new' ? 'choice is-active' : 'choice'}>
              <input
                type="radio"
                name="add-target"
                checked={targetKind === 'new'}
                onChange={() => setTargetKind('new')}
              />
              <span>Create a new preset list</span>
            </label>
            {targetKind === 'new' ? (
              <label className="field">
                <span className="visually-hidden">New list name</span>
                <input
                  className="input"
                  value={newListName}
                  onChange={(event) => setNewListName(event.target.value)}
                  placeholder="e.g. Spring volunteers"
                />
              </label>
            ) : null}
            <div className="sheet-actions">
              <button type="button" className="button button-secondary" onClick={() => setPickingFor(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="button button-primary"
                disabled={!canConfirmAdd}
                onClick={confirmAdd}
              >
                Add
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {draft ? (
        <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="directory-form-title">
          <div className="sheet-card">
            <header className="sheet-header">
              <h2 id="directory-form-title">{draft.id ? 'Edit person' : 'Add person'}</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setDraft(null)}
                aria-label="Close"
              >
                <IconClose className="icon-24" />
              </button>
            </header>
            <label className="field">
              <span className="field-label">Name</span>
              <input
                className="input"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                autoComplete="name"
                autoFocus
              />
            </label>
            <label className="field">
              <span className="field-label">Nickname (optional)</span>
              <input
                className="input nickname-input"
                value={draft.nickname}
                onChange={(event) => setDraft({ ...draft, nickname: event.target.value })}
                autoComplete="nickname"
                placeholder="What they go by"
              />
            </label>
            <label className="field">
              <span className="field-label">Phone</span>
              <input
                className="input"
                value={draft.phone}
                onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
                autoComplete="tel"
                inputMode="tel"
                placeholder="+1 555 123 4567"
              />
              {draftPhoneShort ? (
                <span className="field-hint field-warn">That number looks short. You can still save it.</span>
              ) : (
                <span className="field-hint">International numbers can start with +.</span>
              )}
            </label>
            <label className="field">
              <span className="field-label">Notes (optional)</span>
              <textarea
                className="input textarea"
                rows={3}
                value={draft.notes}
                onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
              />
            </label>
            <div className="sheet-actions">
              <button type="button" className="button button-secondary" onClick={() => setDraft(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={saveDraft}
                disabled={draftNameMissing}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export type { AddTarget };
