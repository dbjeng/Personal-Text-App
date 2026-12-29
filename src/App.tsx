import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Contacts } from './components/Contacts';
import { IconInstall, IconPeople, IconQueue, IconTemplate } from './components/Icons';
import { InstallHelp } from './components/InstallHelp';
import { ListSwitcher } from './components/ListSwitcher';
import { Queue } from './components/Queue';
import { TemplateEditor } from './components/TemplateEditor';
import type { AddTarget } from './components/AllContacts';
import type { ImportDestination } from './components/ImportSheet';
import {
  addDirectoryContactsToList,
  contactsNotAlreadyOnList,
  formatDirectoryImportSummary,
  removeDirectoryContact,
  setDirectoryNickname,
  updateDirectoryContact,
  upsertAppDirectory,
} from './lib/directory';
import {
  appendToList,
  createList,
  deleteList,
  excludeContact,
  markQueuedSent,
  pendingCount,
  queueContact,
  renameList,
  resetActiveListProgress,
  restoreContact,
  setActiveContacts,
  switchList,
  uniqueListName,
  unqueueContact,
} from './lib/lists';
import { resetContactMessage, setContactMessage } from './lib/message';
import { loadData, saveData } from './lib/storage';
import { templatePreviewContact } from './lib/template';
import {
  activeList,
  newContact,
  type AppData,
  type Contact,
  type SendMode,
  type ThemePreference,
} from './lib/types';

type Tab = 'queue' | 'people' | 'template' | 'install';

function applyTheme(theme: ThemePreference) {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);

  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  const color = dark ? '#0b0f17' : '#f4f7fb';
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute('content', color);
  });
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData());
  const [tab, setTab] = useState<Tab>('queue');
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    saveData(data);
  }, [data]);

  useEffect(() => {
    applyTheme(data.theme);
    if (data.theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [data.theme]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0 });
  }, [tab]);

  useEffect(() => {
    const shell = mainRef.current?.parentElement;
    if (!shell) return;
    const lockShellScroll = () => {
      if (shell.scrollTop !== 0) shell.scrollTop = 0;
      if (shell.scrollLeft !== 0) shell.scrollLeft = 0;
    };
    shell.addEventListener('scroll', lockShellScroll);
    return () => shell.removeEventListener('scroll', lockShellScroll);
  }, []);

  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;

    const isEditableField = (element: HTMLElement) => {
      if (element.matches('textarea, select')) return true;
      if (!(element instanceof HTMLInputElement)) return false;
      return !['radio', 'checkbox', 'button', 'submit', 'reset', 'hidden', 'file'].includes(
        element.type,
      );
    };

    const scrollFocusedFieldIntoView = () => {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !main.contains(active)) return;
      if (!isEditableField(active)) return;
      active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!isEditableField(target)) return;
      requestAnimationFrame(scrollFocusedFieldIntoView);
    };

    main.addEventListener('focusin', onFocusIn);
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', scrollFocusedFieldIntoView);
    viewport?.addEventListener('scroll', scrollFocusedFieldIntoView);
    return () => {
      main.removeEventListener('focusin', onFocusIn);
      viewport?.removeEventListener('resize', scrollFocusedFieldIntoView);
      viewport?.removeEventListener('scroll', scrollFocusedFieldIntoView);
    };
  }, []);

  const list = activeList(data);
  const contacts = list.contacts;

  const previewContact = templatePreviewContact(contacts);

  function update(partial: Partial<AppData>) {
    setData((current) => ({ ...current, ...partial }));
  }

  function setContacts(next: Contact[]) {
    setData((current) => upsertAppDirectory(setActiveContacts(current, next), next).data);
  }

  function saveEditedContact(next: Contact[], saved: Contact) {
    setData((current) => {
      const upserted = upsertAppDirectory(setActiveContacts(current, next), next).data;
      return setDirectoryNickname(upserted, saved);
    });
  }

  function markMessaged(id: string, messaged: boolean) {
    setContacts(
      contacts.map((contact) =>
        contact.id === id
          ? { ...contact, messaged, messagedAt: messaged ? Date.now() : null }
          : contact,
      ),
    );
  }

  function resetAll() {
    setData((current) => resetActiveListProgress(current));
  }

  function excludeCurrent(id: string) {
    setData((current) => excludeContact(current, activeList(current).id, id));
  }

  function restoreExcluded(id: string) {
    setData((current) => restoreContact(current, activeList(current).id, id));
  }

  function queueCurrent(id: string) {
    setData((current) => queueContact(current, activeList(current).id, id));
  }

  function unqueueCurrent(id: string) {
    setData((current) => unqueueContact(current, activeList(current).id, id));
  }

  function confirmQueuedSent() {
    setData((current) => markQueuedSent(current, activeList(current).id));
  }

  function changeCustomMessage(id: string, nextMessage: string) {
    setContacts(
      setContactMessage(contacts, id, nextMessage, data.template, data.placeholder),
    );
  }

  function resetCustomMessage(id: string) {
    setContacts(resetContactMessage(contacts, id));
  }

  function handleImport(imported: Contact[], destination: ImportDestination): string {
    const { data: withDirectory, stats } = upsertAppDirectory(data, imported);
    const summary = formatDirectoryImportSummary(stats);

    if (destination.kind === 'directory') {
      setData(withDirectory);
      return summary;
    }

    if (destination.kind === 'new') {
      const label = uniqueListName(withDirectory, destination.name);
      const blankList = {
        id: '',
        name: '',
        contacts: [] as Contact[],
        createdAt: 0,
        excludedIds: [] as string[],
        queuedIds: [] as string[],
      };
      const { toAdd } = contactsNotAlreadyOnList(blankList, imported);
      setData(createList(withDirectory, label, toAdd));
      const count = `${toAdd.length} ${toAdd.length === 1 ? 'person' : 'people'}`;
      return `Imported ${count} into new list “${label}”. ${summary}`;
    }

    const target = activeList(withDirectory);
    const { toAdd, skipped } = contactsNotAlreadyOnList(target, imported);
    setData(appendToList(withDirectory, target.id, toAdd));
    const count = `${toAdd.length} ${toAdd.length === 1 ? 'person' : 'people'}`;
    const skippedBit =
      skipped > 0
        ? ` Skipped ${skipped} already on “${target.name}”.`
        : '';
    return `Added ${count} to “${target.name}”.${skippedBit} ${summary}`;
  }

  function handleDirectoryAdd(person: Pick<Contact, 'name' | 'phone' | 'notes' | 'nickname'>) {
    setData((current) => upsertAppDirectory(current, [person]).data);
  }

  function handleDirectoryEdit(
    id: string,
    person: Pick<Contact, 'name' | 'phone' | 'notes' | 'nickname'>,
  ) {
    setData((current) => updateDirectoryContact(current, id, person));
  }

  function handleDirectoryDelete(id: string) {
    setData((current) => removeDirectoryContact(current, id));
  }

  function handleAddDirectoryToList(contactIds: string[], target: AddTarget): string {
    if (target.kind === 'new') {
      const selected = data.directory.filter((contact) => contactIds.includes(contact.id));
      const copies = selected.map((contact) =>
        newContact({
          name: contact.name,
          phone: contact.phone,
          notes: contact.notes,
          nickname: contact.nickname,
        }),
      );
      const label = uniqueListName(data, target.name);
      setData((current) => createList(current, uniqueListName(current, target.name), copies));
      return `Added ${copies.length} ${copies.length === 1 ? 'person' : 'people'} to new list “${label}”.`;
    }

    const result = addDirectoryContactsToList(data, target.listId, contactIds);
    setData(result.data);
    const listName = data.lists.find((item) => item.id === target.listId)?.name ?? 'that list';
    const addedBit = `${result.added} ${result.added === 1 ? 'person' : 'people'} added to “${listName}”`;
    if (result.skipped > 0) {
      return `${addedBit}. Skipped ${result.skipped} already on that list.`;
    }
    return `${addedBit}.`;
  }

  const switcher = (
    <ListSwitcher
      lists={data.lists}
      activeListId={list.id}
      onSwitch={(id) => setData((current) => switchList(current, id))}
      onCreate={(name) => setData((current) => createList(current, name))}
      onRename={(id, name) => setData((current) => renameList(current, id, name))}
      onDelete={(id) => setData((current) => deleteList(current, id))}
    />
  );

  const left = pendingCount(list);

  return (
    <div className="shell">
      <main className="shell-main" ref={mainRef}>
        {tab === 'queue' ? (
          <Queue
            key={list.id}
            contacts={contacts}
            excludedIds={list.excludedIds ?? []}
            queuedIds={list.queuedIds ?? []}
            listName={list.name}
            listSwitcher={switcher}
            template={data.template}
            placeholder={data.placeholder}
            seenSmsTip={data.seenSmsTip}
            sendMode={data.sendMode}
            shortcutName={data.shortcutName}
            onDismissTip={() => update({ seenSmsTip: true })}
            onMarkMessaged={markMessaged}
            onResetAll={resetAll}
            onExclude={excludeCurrent}
            onRestore={restoreExcluded}
            onQueue={queueCurrent}
            onUnqueue={unqueueCurrent}
            onMarkQueuedSent={confirmQueuedSent}
            onCustomMessageChange={changeCustomMessage}
            onResetCustomMessage={resetCustomMessage}
            onAddPeople={() => setTab('people')}
            onEditTemplate={() => setTab('template')}
          />
        ) : null}
        {tab === 'people' ? (
          <Contacts
            contacts={contacts}
            directory={data.directory}
            lists={data.lists}
            activeListId={list.id}
            currentListName={list.name}
            listSwitcher={switcher}
            onChange={setContacts}
            onSaveEdited={saveEditedContact}
            onImport={handleImport}
            onDirectoryAdd={handleDirectoryAdd}
            onDirectoryEdit={handleDirectoryEdit}
            onDirectoryDelete={handleDirectoryDelete}
            onAddDirectoryToList={handleAddDirectoryToList}
          />
        ) : null}
        {tab === 'template' ? (
          <TemplateEditor
            template={data.template}
            placeholder={data.placeholder}
            previewName={previewContact.name}
            previewNickname={previewContact.nickname}
            onTemplateChange={(template) => update({ template })}
            onPlaceholderChange={(placeholder) => update({ placeholder })}
          />
        ) : null}
        {tab === 'install' ? (
          <InstallHelp
            theme={data.theme}
            sendMode={data.sendMode}
            shortcutName={data.shortcutName}
            onThemeChange={(theme) => update({ theme })}
            onSendModeChange={(sendMode: SendMode) => update({ sendMode })}
            onShortcutNameChange={(shortcutName) => update({ shortcutName })}
          />
        ) : null}
      </main>

      <nav className="tabbar" aria-label="Primary">
        <div className="tabbar-inner">
          <TabButton
            label="Text"
            badge={left > 0 ? left : undefined}
            active={tab === 'queue'}
            onClick={() => setTab('queue')}
          >
            <IconQueue className="tab-icon" />
          </TabButton>
          <TabButton label="People" active={tab === 'people'} onClick={() => setTab('people')}>
            <IconPeople className="tab-icon" />
          </TabButton>
          <TabButton label="Template" active={tab === 'template'} onClick={() => setTab('template')}>
            <IconTemplate className="tab-icon" />
          </TabButton>
          <TabButton label="Install" active={tab === 'install'} onClick={() => setTab('install')}>
            <IconInstall className="tab-icon" />
          </TabButton>
        </div>
      </nav>
    </div>
  );
}

function TabButton({
  label,
  active,
  badge,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  badge?: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={active ? 'tab-button is-active' : 'tab-button'}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
    >
      <span className="tab-icon-wrap">
        {children}
        {badge !== undefined ? <span className="tab-badge">{badge > 99 ? '99+' : badge}</span> : null}
      </span>
      <span>{label}</span>
    </button>
  );
}
