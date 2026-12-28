import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Contacts } from './components/Contacts';
import { IconInstall, IconPeople, IconQueue, IconTemplate } from './components/Icons';
import { InstallHelp } from './components/InstallHelp';
import { ListSwitcher } from './components/ListSwitcher';
import { Queue } from './components/Queue';
import { TemplateEditor } from './components/TemplateEditor';
import type { ImportDestination } from './components/ImportSheet';
import {
  appendToList,
  createList,
  deleteList,
  pendingCount,
  renameList,
  setActiveContacts,
  switchList,
  uniqueListName,
} from './lib/lists';
import { loadData, saveData } from './lib/storage';
import { activeList, type AppData, type Contact, type ThemePreference } from './lib/types';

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
  const tabbarRef = useRef<HTMLElement>(null);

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
    const bar = tabbarRef.current;
    const viewport = window.visualViewport;
    if (!bar || !viewport) return;

    const pinToVisibleBottom = () => {
      const gap = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      bar.style.bottom = `${gap}px`;
    };

    pinToVisibleBottom();
    viewport.addEventListener('resize', pinToVisibleBottom);
    viewport.addEventListener('scroll', pinToVisibleBottom);
    window.addEventListener('resize', pinToVisibleBottom);
    window.addEventListener('orientationchange', pinToVisibleBottom);
    return () => {
      viewport.removeEventListener('resize', pinToVisibleBottom);
      viewport.removeEventListener('scroll', pinToVisibleBottom);
      window.removeEventListener('resize', pinToVisibleBottom);
      window.removeEventListener('orientationchange', pinToVisibleBottom);
      bar.style.bottom = '';
    };
  }, []);

  const list = activeList(data);
  const contacts = list.contacts;

  const previewName = useMemo(() => {
    const pending = contacts.find((contact) => !contact.messaged && contact.name.trim());
    return pending?.name ?? contacts[0]?.name ?? 'Alex';
  }, [contacts]);

  function update(partial: Partial<AppData>) {
    setData((current) => ({ ...current, ...partial }));
  }

  function setContacts(next: Contact[]) {
    setData((current) => setActiveContacts(current, next));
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
    setContacts(
      contacts.map((contact) => ({ ...contact, messaged: false, messagedAt: null })),
    );
  }

  function handleImport(imported: Contact[], destination: ImportDestination): string {
    const count = `${imported.length} ${imported.length === 1 ? 'person' : 'people'}`;
    if (destination.kind === 'new') {
      const label = uniqueListName(data, destination.name);
      setData((current) => createList(current, uniqueListName(current, destination.name), imported));
      return `Imported ${count} into new list “${label}”.`;
    }
    setData((current) => appendToList(current, activeList(current).id, imported));
    return `Added ${count} to “${list.name}”.`;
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
      <main className="shell-main">
        {tab === 'queue' ? (
          <Queue
            key={list.id}
            contacts={contacts}
            listName={list.name}
            listSwitcher={switcher}
            template={data.template}
            placeholder={data.placeholder}
            seenSmsTip={data.seenSmsTip}
            onDismissTip={() => update({ seenSmsTip: true })}
            onMarkMessaged={markMessaged}
            onResetAll={resetAll}
            onAddPeople={() => setTab('people')}
            onEditTemplate={() => setTab('template')}
          />
        ) : null}
        {tab === 'people' ? (
          <Contacts
            key={list.id}
            contacts={contacts}
            currentListName={list.name}
            listSwitcher={switcher}
            onChange={setContacts}
            onImport={handleImport}
          />
        ) : null}
        {tab === 'template' ? (
          <TemplateEditor
            template={data.template}
            placeholder={data.placeholder}
            previewName={previewName}
            onTemplateChange={(template) => update({ template })}
            onPlaceholderChange={(placeholder) => update({ placeholder })}
          />
        ) : null}
        {tab === 'install' ? (
          <InstallHelp
            theme={data.theme}
            onThemeChange={(theme) => update({ theme })}
          />
        ) : null}
      </main>

      <nav className="tabbar" aria-label="Primary" ref={tabbarRef}>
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
