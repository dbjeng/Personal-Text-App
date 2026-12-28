import { useState } from 'react';
import { pendingCount } from '../lib/lists';
import type { PresetList } from '../lib/types';
import { IconClose, IconPlus } from './Icons';

type Props = {
  lists: PresetList[];
  activeListId: string;
  onSwitch: (listId: string) => void;
  onCreate: (name: string) => void;
  onRename: (listId: string, name: string) => void;
  onDelete: (listId: string) => void;
};

export function ListSwitcher({
  lists,
  activeListId,
  onSwitch,
  onCreate,
  onRename,
  onDelete,
}: Props) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const active = lists.find((list) => list.id === activeListId) ?? lists[0];

  function close() {
    setOpen(false);
    setCreating(false);
    setNewName('');
    setRenamingId(null);
    setConfirmDeleteId(null);
  }

  function submitCreate() {
    const name = newName.trim();
    if (!name) return;
    onCreate(name);
    close();
  }

  function submitRename(listId: string) {
    const name = renameValue.trim();
    if (name) onRename(listId, name);
    setRenamingId(null);
  }

  function requestDelete(list: PresetList) {
    if (list.contacts.length === 0) {
      onDelete(list.id);
      return;
    }
    setConfirmDeleteId(list.id);
  }

  return (
    <>
      <button
        type="button"
        className="list-switcher"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Current list: ${active?.name ?? ''}. Switch or manage lists`}
      >
        <span className="list-switcher-label">List</span>
        <span className="list-switcher-name">{active?.name ?? 'My list'}</span>
        <span className="list-switcher-count">
          {lists.length} {lists.length === 1 ? 'list' : 'lists'}
        </span>
        <svg className="list-switcher-chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M7.4 9.4a1 1 0 0 1 1.4 0L12 12.6l3.2-3.2a1 1 0 1 1 1.4 1.4l-3.9 3.9a1 1 0 0 1-1.4 0l-3.9-3.9a1 1 0 0 1 0-1.4"
          />
        </svg>
      </button>

      {open ? (
        <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="lists-title">
          <div className="sheet-card sheet-scroll">
            <header className="sheet-header">
              <h2 id="lists-title">Your lists</h2>
              <button type="button" className="icon-button" onClick={close} aria-label="Close">
                <IconClose className="icon-24" />
              </button>
            </header>
            <p className="field-hint">
              Each list keeps its own people and sent progress. Your message template is shared.
            </p>

            <ul className="list-picker">
              {lists.map((list) => {
                const isActive = list.id === active?.id;
                const left = pendingCount(list);
                return (
                  <li key={list.id} className={isActive ? 'list-item is-active' : 'list-item'}>
                    {renamingId === list.id ? (
                      <form
                        className="inline-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          submitRename(list.id);
                        }}
                      >
                        <input
                          className="input"
                          value={renameValue}
                          onChange={(event) => setRenameValue(event.target.value)}
                          aria-label="List name"
                          autoFocus
                        />
                        <div className="toolbar">
                          <button type="submit" className="button button-primary">
                            Save name
                          </button>
                          <button
                            type="button"
                            className="button button-secondary"
                            onClick={() => setRenamingId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="list-item-main"
                          onClick={() => {
                            onSwitch(list.id);
                            close();
                          }}
                          aria-current={isActive ? 'true' : undefined}
                        >
                          <span className="list-item-name">
                            {list.name}
                            {isActive ? <span className="pill pill-current">Current</span> : null}
                          </span>
                          <span className="person-meta">
                            {list.contacts.length}{' '}
                            {list.contacts.length === 1 ? 'person' : 'people'}
                            {list.contacts.length > 0 ? ` · ${left} left to text` : ''}
                          </span>
                        </button>
                        <div className="list-item-actions">
                          <button
                            type="button"
                            className="button button-ghost"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setRenamingId(list.id);
                              setRenameValue(list.name);
                            }}
                          >
                            Rename
                          </button>
                          <button
                            type="button"
                            className="button button-ghost"
                            onClick={() => requestDelete(list)}
                          >
                            Delete
                          </button>
                        </div>
                        {confirmDeleteId === list.id ? (
                          <div className="banner banner-danger">
                            Delete “{list.name}” and its {list.contacts.length}{' '}
                            {list.contacts.length === 1 ? 'person' : 'people'}?
                            <div className="toolbar">
                              <button
                                type="button"
                                className="button button-danger"
                                onClick={() => {
                                  onDelete(list.id);
                                  setConfirmDeleteId(null);
                                }}
                              >
                                Delete list
                              </button>
                              <button
                                type="button"
                                className="button button-secondary"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Keep
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>

            {creating ? (
              <form
                className="inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitCreate();
                }}
              >
                <label className="field">
                  <span className="field-label">New list name</span>
                  <input
                    className="input"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    placeholder="e.g. Spring volunteers"
                    autoFocus
                  />
                </label>
                <div className="toolbar">
                  <button type="submit" className="button button-primary" disabled={!newName.trim()}>
                    Create list
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => {
                      setCreating(false);
                      setNewName('');
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  setCreating(true);
                  setRenamingId(null);
                }}
              >
                <IconPlus className="button-icon" />
                New list
              </button>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
