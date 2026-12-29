import { useMemo, useState } from 'react';
import {
  applyMapping,
  type ColumnMapping,
  type CsvTable,
  type ImportResult,
} from '../lib/csv';
import { formatPhoneDisplay } from '../lib/sms';
import { IconClose } from './Icons';

export type ImportDestination =
  | { kind: 'new'; name: string }
  | { kind: 'current' }
  | { kind: 'directory' };

export type ImportDestinationKind = ImportDestination['kind'];

type Props = {
  fileName: string;
  table: CsvTable;
  initialMapping: ColumnMapping;
  defaultListName: string;
  currentListName: string;
  defaultDestination?: ImportDestinationKind;
  onCancel: () => void;
  onImport: (result: ImportResult, destination: ImportDestination) => void;
};

const NONE = '';

function toValue(column: number | null): string {
  return column === null ? NONE : String(column);
}

function fromValue(value: string): number | null {
  return value === NONE ? null : Number(value);
}

export function ImportSheet({
  fileName,
  table,
  initialMapping,
  defaultListName,
  currentListName,
  defaultDestination = 'new',
  onCancel,
  onImport,
}: Props) {
  const [mapping, setMapping] = useState<ColumnMapping>(initialMapping);
  const [destination, setDestination] = useState<ImportDestinationKind>(defaultDestination);
  const [listName, setListName] = useState(defaultListName);

  const result = useMemo(() => applyMapping(table, mapping), [table, mapping]);
  const preview = result.contacts.slice(0, 3);
  const columnCount = table.headers.length;
  const validCount = result.contacts.length;
  const nameChosen =
    mapping.nameMode === 'single'
      ? mapping.nameColumn !== null
      : mapping.firstNameColumn !== null || mapping.lastNameColumn !== null;
  const canImport =
    validCount > 0 &&
    mapping.phoneColumn !== null &&
    (destination !== 'new' || listName.trim() !== '');

  function columnOptions(includeNone: boolean, noneLabel = 'None') {
    return (
      <>
        {includeNone ? <option value={NONE}>{noneLabel}</option> : null}
        {table.headers.map((header, index) => (
          <option key={index} value={String(index)}>
            {header}
          </option>
        ))}
      </>
    );
  }

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="import-title">
      <div className="sheet-card import-sheet">
        <div className="sheet-scroll-body">
        <header className="sheet-header">
          <h2 id="import-title">Import preview</h2>
          <button type="button" className="icon-button" onClick={onCancel} aria-label="Close">
            <IconClose className="icon-24" />
          </button>
        </header>
        <p className="field-hint import-file">
          {fileName} · {table.rows.length} {table.rows.length === 1 ? 'row' : 'rows'} ·{' '}
          {columnCount} {columnCount === 1 ? 'column' : 'columns'}
        </p>

        <div className="banner banner-success import-summary" role="status">
          <strong>
            {validCount} {validCount === 1 ? 'person' : 'people'} will be imported
          </strong>
          <span>
            {result.ignoredColumns > 0
              ? `Ignoring ${result.ignoredColumns} other ${result.ignoredColumns === 1 ? 'column' : 'columns'}.`
              : 'Using every column.'}
            {result.skippedNoPhone > 0
              ? ` Skipping ${result.skippedNoPhone} ${result.skippedNoPhone === 1 ? 'row' : 'rows'} with no phone number.`
              : ''}
          </span>
        </div>

        <fieldset className="map-group">
          <legend>Where should they go?</legend>
          <label className={destination === 'new' ? 'choice is-active' : 'choice'}>
            <input
              type="radio"
              name="import-destination"
              checked={destination === 'new'}
              onChange={() => setDestination('new')}
            />
            <span>Create a new preset list</span>
          </label>
          {destination === 'new' ? (
            <label className="field">
              <span className="visually-hidden">New list name</span>
              <input
                className="input"
                value={listName}
                onChange={(event) => setListName(event.target.value)}
              />
            </label>
          ) : null}
          <label className={destination === 'current' ? 'choice is-active' : 'choice'}>
            <input
              type="radio"
              name="import-destination"
              checked={destination === 'current'}
              onChange={() => setDestination('current')}
            />
            <span>Add to the current list ({currentListName})</span>
          </label>
          <label className={destination === 'directory' ? 'choice is-active' : 'choice'}>
            <input
              type="radio"
              name="import-destination"
              checked={destination === 'directory'}
              onChange={() => setDestination('directory')}
            />
            <span>All Contacts only</span>
          </label>
          <p className="field-hint">
            Everyone imported is saved to All Contacts. Re-importing updates existing people by phone number and does not create duplicates.
          </p>
        </fieldset>

        <fieldset className="map-group">
          <legend>Name</legend>
          <div className="segmented" role="radiogroup" aria-label="How names are stored">
            <label
              className={
                mapping.nameMode === 'single' ? 'segmented-option is-active' : 'segmented-option'
              }
            >
              <input
                type="radio"
                name="name-mode"
                checked={mapping.nameMode === 'single'}
                onChange={() => setMapping({ ...mapping, nameMode: 'single' })}
              />
              One column
            </label>
            <label
              className={
                mapping.nameMode === 'split' ? 'segmented-option is-active' : 'segmented-option'
              }
            >
              <input
                type="radio"
                name="name-mode"
                checked={mapping.nameMode === 'split'}
                onChange={() => setMapping({ ...mapping, nameMode: 'split' })}
              />
              First + last
            </label>
          </div>

          {mapping.nameMode === 'single' ? (
            <label className="field">
              <span className="field-label">Name column</span>
              <select
                className="input select"
                value={toValue(mapping.nameColumn)}
                onChange={(event) =>
                  setMapping({ ...mapping, nameColumn: fromValue(event.target.value) })
                }
              >
                {columnOptions(true, 'None')}
              </select>
            </label>
          ) : (
            <div className="map-pair">
              <label className="field">
                <span className="field-label">First name</span>
                <select
                  className="input select"
                  value={toValue(mapping.firstNameColumn)}
                  onChange={(event) =>
                    setMapping({ ...mapping, firstNameColumn: fromValue(event.target.value) })
                  }
                >
                  {columnOptions(true, 'None')}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Last name</span>
                <select
                  className="input select"
                  value={toValue(mapping.lastNameColumn)}
                  onChange={(event) =>
                    setMapping({ ...mapping, lastNameColumn: fromValue(event.target.value) })
                  }
                >
                  {columnOptions(true, 'Optional')}
                </select>
              </label>
            </div>
          )}
          {!nameChosen ? (
            <span className="field-hint field-warn">
              No name column chosen. People will be imported without a name.
            </span>
          ) : null}
        </fieldset>

        <label className="field">
          <span className="field-label">Phone column</span>
          <select
            className="input select"
            value={toValue(mapping.phoneColumn)}
            onChange={(event) =>
              setMapping({ ...mapping, phoneColumn: fromValue(event.target.value) })
            }
          >
            {columnOptions(true, 'Choose a column')}
          </select>
          {mapping.phoneColumn === null ? (
            <span className="field-hint field-warn">Pick the column that holds phone numbers.</span>
          ) : null}
        </label>

        <label className="field">
          <span className="field-label">Notes column (optional)</span>
          <select
            className="input select"
            value={toValue(mapping.notesColumn)}
            onChange={(event) =>
              setMapping({ ...mapping, notesColumn: fromValue(event.target.value) })
            }
          >
            {columnOptions(true, 'None')}
          </select>
        </label>

        <label className="field">
          <span className="field-label">Nickname column (optional)</span>
          <select
            className="input select"
            value={toValue(mapping.nicknameColumn)}
            onChange={(event) =>
              setMapping({ ...mapping, nicknameColumn: fromValue(event.target.value) })
            }
          >
            {columnOptions(true, 'None')}
          </select>
        </label>

        <div className="preview-card">
          <div className="preview-label">Preview</div>
          {preview.length === 0 ? (
            <p className="empty-copy">No rows with a phone number for this column choice.</p>
          ) : (
            <ul className="import-preview">
              {preview.map((contact, index) => (
                <li key={index} className="import-preview-row">
                  <span className="person-name">
                    {contact.name || 'No name'}
                    {contact.nickname ? ` · "${contact.nickname}"` : ''}
                  </span>
                  <span className="person-meta">{formatPhoneDisplay(contact.phone)}</span>
                  {mapping.notesColumn !== null && contact.notes ? (
                    <span className="person-notes">{contact.notes}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {validCount > preview.length ? (
            <p className="field-hint">and {validCount - preview.length} more</p>
          ) : null}
        </div>

        </div>

        <div className="sheet-actions">
          <button type="button" className="button button-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={!canImport}
            onClick={() =>
              onImport(
                result,
                destination === 'new'
                  ? { kind: 'new', name: listName.trim() }
                  : destination === 'directory'
                    ? { kind: 'directory' }
                    : { kind: 'current' },
              )
            }
          >
            Import {validCount > 0 ? validCount : ''}
          </button>
        </div>
      </div>
    </div>
  );
}

type VcardProps = {
  fileName: string;
  contacts: { name: string; phone: string; notes: string; nickname?: string }[];
  total: number;
  skippedNoPhone: number;
  defaultListName: string;
  currentListName: string;
  defaultDestination?: ImportDestinationKind;
  onCancel: () => void;
  onImport: (destination: ImportDestination) => void;
};

export function VcardImportSheet({
  fileName,
  contacts,
  total,
  skippedNoPhone,
  defaultListName,
  currentListName,
  defaultDestination = 'new',
  onCancel,
  onImport,
}: VcardProps) {
  const [destination, setDestination] = useState<ImportDestinationKind>(defaultDestination);
  const [listName, setListName] = useState(defaultListName);
  const preview = contacts.slice(0, 3);
  const validCount = contacts.length;
  const canImport = validCount > 0 && (destination !== 'new' || listName.trim() !== '');

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="vcf-import-title">
      <div className="sheet-card import-sheet vcf-import-sheet">
        <div className="sheet-scroll-body">
        <header className="sheet-header">
          <h2 id="vcf-import-title">Import preview</h2>
          <button type="button" className="icon-button" onClick={onCancel} aria-label="Close">
            <IconClose className="icon-24" />
          </button>
        </header>
        <p className="field-hint import-file">
          {fileName} · {total} {total === 1 ? 'contact' : 'contacts'} in file
        </p>

        <div className="banner banner-success import-summary" role="status">
          <strong>
            {validCount} {validCount === 1 ? 'person' : 'people'} will be imported
          </strong>
          <span>
            {skippedNoPhone > 0
              ? `Skipping ${skippedNoPhone} ${skippedNoPhone === 1 ? 'contact' : 'contacts'} with no phone number.`
              : 'Every contact in this file has a phone number.'}
          </span>
        </div>

        <fieldset className="map-group">
          <legend>Where should they go?</legend>
          <label className={destination === 'new' ? 'choice is-active' : 'choice'}>
            <input
              type="radio"
              name="vcf-import-destination"
              checked={destination === 'new'}
              onChange={() => setDestination('new')}
            />
            <span>Create a new preset list</span>
          </label>
          {destination === 'new' ? (
            <label className="field">
              <span className="visually-hidden">New list name</span>
              <input
                className="input"
                value={listName}
                onChange={(event) => setListName(event.target.value)}
              />
            </label>
          ) : null}
          <label className={destination === 'current' ? 'choice is-active' : 'choice'}>
            <input
              type="radio"
              name="vcf-import-destination"
              checked={destination === 'current'}
              onChange={() => setDestination('current')}
            />
            <span>Add to the current list ({currentListName})</span>
          </label>
          <label className={destination === 'directory' ? 'choice is-active' : 'choice'}>
            <input
              type="radio"
              name="vcf-import-destination"
              checked={destination === 'directory'}
              onChange={() => setDestination('directory')}
            />
            <span>All Contacts only</span>
          </label>
          <p className="field-hint">
            Everyone imported is saved to All Contacts. Re-importing an updated iPhone export adds new people and updates existing ones without creating duplicates.
          </p>
        </fieldset>

        <div className="preview-card">
          <div className="preview-label">Preview</div>
          {preview.length === 0 ? (
            <p className="empty-copy">No contacts with a phone number were found.</p>
          ) : (
            <ul className="import-preview">
              {preview.map((contact, index) => (
                <li key={index} className="import-preview-row">
                  <span className="person-name">
                    {contact.name || 'No name'}
                    {contact.nickname ? ` · "${contact.nickname}"` : ''}
                  </span>
                  <span className="person-meta">{formatPhoneDisplay(contact.phone)}</span>
                  {contact.notes ? <span className="person-notes">{contact.notes}</span> : null}
                </li>
              ))}
            </ul>
          )}
          {validCount > preview.length ? (
            <p className="field-hint">and {validCount - preview.length} more</p>
          ) : null}
        </div>

        </div>

        <div className="sheet-actions">
          <button type="button" className="button button-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={!canImport}
            onClick={() =>
              onImport(
                destination === 'new'
                  ? { kind: 'new', name: listName.trim() }
                  : destination === 'directory'
                    ? { kind: 'directory' }
                    : { kind: 'current' },
              )
            }
          >
            Import {validCount > 0 ? validCount : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
