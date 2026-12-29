import { useRef, useState, type ReactNode } from 'react';
import {
  contactsToCsv,
  detectMapping,
  listNameFromFilename,
  parseCsvTable,
  type ColumnMapping,
  type CsvTable,
  type ImportResult,
} from '../lib/csv';
import { avatarColor, formatContactLabel, initials } from '../lib/format';
import { formatPhoneDisplay, phoneDigitCount } from '../lib/sms';
import { newContact, withNickname, type Contact, type PresetList } from '../lib/types';
import { IconClose, IconPlus } from './Icons';
import { ImportSheet, VcardImportSheet, type ImportDestination } from './ImportSheet';
import { looksLikeVCard, parseVCards, type VCardParseResult } from '../lib/vcard';
import { AllContacts, type AddTarget } from './AllContacts';

type PeopleView = 'list' | 'directory';

type Props = {
  contacts: Contact[];
  directory: Contact[];
  lists: PresetList[];
  activeListId: string;
  currentListName: string;
  listSwitcher: ReactNode;
  onChange: (contacts: Contact[]) => void;
  onSaveEdited: (contacts: Contact[], saved: Contact) => void;
  onImport: (contacts: Contact[], destination: ImportDestination) => string;
  onDirectoryAdd: (person: Pick<Contact, 'name' | 'phone' | 'notes' | 'nickname'>) => void;
  onDirectoryEdit: (
    id: string,
    person: Pick<Contact, 'name' | 'phone' | 'notes' | 'nickname'>,
  ) => void;
  onDirectoryDelete: (id: string) => void;
  onAddDirectoryToList: (contactIds: string[], target: AddTarget) => string;
};

type Draft = {
  id: string | null;
  name: string;
  phone: string;
  notes: string;
  nickname: string;
};

const emptyDraft = (): Draft => ({ id: null, name: '', phone: '', notes: '', nickname: '' });

export function Contacts({
  contacts,
  directory,
  lists,
  activeListId,
  currentListName,
  listSwitcher,
  onChange,
  onSaveEdited,
  onImport,
  onDirectoryAdd,
  onDirectoryEdit,
  onDirectoryDelete,
  onAddDirectoryToList,
}: Props) {
  const [view, setView] = useState<PeopleView>('list');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    table: CsvTable;
    mapping: ColumnMapping;
    defaultListName: string;
  } | null>(null);
  const [pendingVcard, setPendingVcard] = useState<{
    fileName: string;
    result: VCardParseResult;
    defaultListName: string;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = contacts.filter((contact) => {
    const haystack = `${contact.name} ${contact.nickname ?? ''} ${contact.phone} ${contact.notes}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  function openNew() {
    setConfirmId(null);
    setDraft(emptyDraft());
  }

  function openEdit(contact: Contact) {
    setConfirmId(null);
    setDraft({
      id: contact.id,
      name: contact.name,
      phone: contact.phone,
      notes: contact.notes,
      nickname: contact.nickname ?? '',
    });
  }

  function saveDraft() {
    if (!draft) return;
    const name = draft.name.trim();
    const phone = draft.phone.trim();
    const notes = draft.notes.trim();
    const nickname = draft.nickname.trim();
    if (!name) return;

    if (draft.id) {
      const next = contacts.map((contact) =>
        contact.id === draft.id
          ? withNickname({ ...contact, name, phone, notes }, nickname)
          : contact,
      );
      const saved = next.find((contact) => contact.id === draft.id);
      if (saved) onSaveEdited(next, saved);
    } else {
      onChange([...contacts, newContact({ name, phone, notes, nickname })]);
    }
    setDraft(null);
  }

  function remove(id: string) {
    onChange(contacts.filter((contact) => contact.id !== id));
    setConfirmId(null);
  }

  function toggleMessaged(id: string) {
    onChange(
      contacts.map((contact) =>
        contact.id === id
          ? {
              ...contact,
              messaged: !contact.messaged,
              messagedAt: contact.messaged ? null : Date.now(),
            }
          : contact,
      ),
    );
  }

  function onImportFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const isVcard =
        /\.(vcf|vcard)$/i.test(file.name) ||
        /vcard/i.test(file.type) ||
        looksLikeVCard(text);
      if (isVcard) {
        const result = parseVCards(text);
        if (result.total === 0) {
          setImportMessage('No contacts were found in that .vcf file.');
          return;
        }
        setImportMessage(null);
        setPendingVcard({
          fileName: file.name,
          result,
          defaultListName: listNameFromFilename(file.name),
        });
        return;
      }
      const table = parseCsvTable(text);
      if (table.rows.length === 0) {
        setImportMessage('That file has no rows to import.');
        return;
      }
      setImportMessage(null);
      setPendingImport({
        fileName: file.name,
        table,
        mapping: detectMapping(table),
        defaultListName: listNameFromFilename(file.name),
      });
    };
    reader.onerror = () => setImportMessage('Could not read that file.');
    reader.readAsText(file);
  }

  function confirmImport(result: ImportResult, destination: ImportDestination) {
    const imported = result.contacts.map((row) =>
      newContact({
        name: row.name,
        phone: row.phone,
        notes: row.notes,
        nickname: row.nickname,
      }),
    );
    const message = onImport(imported, destination);
    const skipped = result.skippedNoPhone;
    setImportMessage(
      skipped > 0
        ? `${message} Skipped ${skipped} ${skipped === 1 ? 'row' : 'rows'} with no phone number.`
        : message,
    );
    setPendingImport(null);
  }

  function exportCsv() {
    const csv = contactsToCsv(contacts);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    const safeName = currentListName.replace(/[^\w\- ]+/g, '').trim() || 'people';
    anchor.download = `${safeName}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const draftNameMissing = draft !== null && draft.name.trim() === '';
  const draftPhoneShort =
    draft !== null && draft.phone.trim() !== '' && phoneDigitCount(draft.phone) < 7;

  return (
    <section className="page">
      <header className="page-header row-header">
        <div>
          <h1>People</h1>
          <p className="lede">
            {view === 'directory'
              ? directory.length === 0
                ? 'Everyone you add or import is saved here across all lists.'
                : `${directory.length} ${directory.length === 1 ? 'person' : 'people'} saved in All Contacts.`
              : contacts.length === 0
                ? 'Add people one at a time or import a CSV.'
                : `${contacts.length} ${contacts.length === 1 ? 'person' : 'people'} in ${currentListName}.`}
          </p>
        </div>
      </header>

      <div className="segmented people-scope" role="tablist" aria-label="People view">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'list'}
          className={view === 'list' ? 'segmented-option is-active' : 'segmented-option'}
          onClick={() => setView('list')}
        >
          This List ({contacts.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'directory'}
          className={view === 'directory' ? 'segmented-option is-active' : 'segmented-option'}
          onClick={() => setView('directory')}
        >
          All Contacts ({directory.length})
        </button>
      </div>

      {view === 'list' ? listSwitcher : null}

      {view === 'directory' ? (
        <AllContacts
          directory={directory}
          lists={lists}
          activeListId={activeListId}
          currentListName={currentListName}
          importMessage={importMessage}
          onDismissImportMessage={() => setImportMessage(null)}
          onAdd={onDirectoryAdd}
          onEdit={onDirectoryEdit}
          onDelete={onDirectoryDelete}
          onAddToList={onAddDirectoryToList}
          onImportClick={() => fileRef.current?.click()}
        />
      ) : null}

      {view === 'list' ? (
      <>

      <div className="toolbar-stack">
        <button type="button" className="button button-primary" onClick={openNew}>
          <IconPlus className="button-icon" />
          Add person
        </button>
        <div className="toolbar">
        <button
          type="button"
          className="button button-secondary"
          onClick={() => fileRef.current?.click()}
        >
          Import CSV / .vcf
        </button>
        {contacts.length > 0 ? (
          <button type="button" className="button button-secondary" onClick={exportCsv}>
            Export
          </button>
        ) : null}
        </div>
        <p className="field-hint import-tip">
          iPhone: Contacts → Lists → touch and hold a list → Export → Save to Files, then pick the .vcf file here.
        </p>
      </div>

      {importMessage ? (
        <div className="banner" role="status">
          {importMessage}
          <button type="button" className="text-button" onClick={() => setImportMessage(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      {contacts.length > 0 ? (
        <label className="field">
          <span className="visually-hidden">Search people</span>
          <input
            className="input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, nickname, or number"
          />
        </label>
      ) : null}

      {filtered.length === 0 && contacts.length > 0 ? (
        <p className="empty-copy">No one matches that search.</p>
      ) : null}

      {contacts.length === 0 ? (
        <div className="empty-card">
          <p>
            This list is empty. Import a CSV from Airtable or a spreadsheet, or a .vcf
            export from iPhone Contacts.
          </p>
        </div>
      ) : (
        <ul className="people-list">
          {filtered.map((contact) => (
            <li key={contact.id} className="person-row">
              <span
                className="avatar"
                style={{ background: avatarColor(contact.id + contact.name) }}
                aria-hidden="true"
              >
                {initials(contact.name)}
              </span>
              <div className="person-copy">
                <div className="person-name">
                  {formatContactLabel(contact.name, contact.nickname)}
                  {contact.messaged ? <span className="pill pill-sent">Sent</span> : null}
                </div>
                <div className="person-meta">
                  {contact.phone ? formatPhoneDisplay(contact.phone) : 'No phone number'}
                </div>
                {contact.notes ? <div className="person-notes">{contact.notes}</div> : null}
              </div>
              <div className="person-actions">
                <button type="button" className="button button-ghost" onClick={() => openEdit(contact)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => toggleMessaged(contact.id)}
                >
                  {contact.messaged ? 'Not yet' : 'Mark sent'}
                </button>
                {confirmId === contact.id ? (
                  <button
                    type="button"
                    className="button button-danger"
                    onClick={() => remove(contact.id)}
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
          ))}
        </ul>
      )}

      </>
      ) : null}

      <input
        ref={fileRef}
        type="file"
        accept=".csv,.vcf,.vcard,text/csv,text/vcard,text/x-vcard"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onImportFile(file);
          event.target.value = '';
        }}
      />

      {pendingVcard ? (
        <VcardImportSheet
          fileName={pendingVcard.fileName}
          contacts={pendingVcard.result.contacts}
          total={pendingVcard.result.total}
          skippedNoPhone={pendingVcard.result.skippedNoPhone}
          defaultListName={pendingVcard.defaultListName}
          currentListName={currentListName}
          defaultDestination={view === 'directory' ? 'directory' : 'new'}
          onCancel={() => setPendingVcard(null)}
          onImport={(destination) => {
            const imported = pendingVcard.result.contacts.map((row) =>
              newContact({
                name: row.name,
                phone: row.phone,
                notes: row.notes,
                nickname: row.nickname,
              }),
            );
            const message = onImport(imported, destination);
            const skipped = pendingVcard.result.skippedNoPhone;
            setImportMessage(
              skipped > 0
                ? `${message} Skipped ${skipped} ${skipped === 1 ? 'contact' : 'contacts'} with no phone number.`
                : message,
            );
            setPendingVcard(null);
          }}
        />
      ) : null}

      {pendingImport ? (
        <ImportSheet
          fileName={pendingImport.fileName}
          table={pendingImport.table}
          initialMapping={pendingImport.mapping}
          defaultListName={pendingImport.defaultListName}
          currentListName={currentListName}
          defaultDestination={view === 'directory' ? 'directory' : 'new'}
          onCancel={() => setPendingImport(null)}
          onImport={confirmImport}
        />
      ) : null}

      {draft ? (
        <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="contact-form-title">
          <div className="sheet-card">
            <header className="sheet-header">
              <h2 id="contact-form-title">{draft.id ? 'Edit person' : 'Add person'}</h2>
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
    </section>
  );
}
