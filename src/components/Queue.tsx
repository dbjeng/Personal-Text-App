import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { avatarColor, initials } from '../lib/format';
import { hasCustomMessage, messageForContact } from '../lib/message';
import { isIOS } from '../lib/platform';
import { buildShortcutUrl, buildSmsHref, formatPhoneDisplay, resolveShortcutName } from '../lib/sms';
import type { Contact, SendMode } from '../lib/types';

type Props = {
  contacts: Contact[];
  excludedIds: string[];
  listName: string;
  listSwitcher: ReactNode;
  template: string;
  placeholder: string;
  seenSmsTip: boolean;
  sendMode: SendMode;
  shortcutName: string;
  onDismissTip: () => void;
  onMarkMessaged: (id: string, messaged: boolean) => void;
  onResetAll: () => void;
  onExclude: (id: string) => void;
  onRestore: (id: string) => void;
  onCustomMessageChange: (id: string, message: string) => void;
  onResetCustomMessage: (id: string) => void;
  onAddPeople: () => void;
  onEditTemplate: () => void;
};

export function Queue({
  contacts,
  excludedIds,
  listName,
  listSwitcher,
  template,
  placeholder,
  seenSmsTip,
  sendMode,
  shortcutName,
  onDismissTip,
  onMarkMessaged,
  onResetAll,
  onExclude,
  onRestore,
  onCustomMessageChange,
  onResetCustomMessage,
  onAddPeople,
  onEditTemplate,
}: Props) {
  const ios = useMemo(() => isIOS(), []);
  const excluded = useMemo(() => new Set(excludedIds ?? []), [excludedIds]);
  const pending = contacts.filter((contact) => !contact.messaged && !excluded.has(contact.id));
  const sent = contacts.filter((contact) => contact.messaged && !excluded.has(contact.id));
  const excludedPeople = contacts.filter((contact) => excluded.has(contact.id));
  const messageRef = useRef<HTMLTextAreaElement>(null);

  const [focusId, setFocusId] = useState<string | null>(null);
  const [awaitingId, setAwaitingId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const current =
    (focusId ? pending.find((contact) => contact.id === focusId) : undefined) ??
    pending[0] ??
    null;

  useEffect(() => {
    if (focusId && !pending.some((contact) => contact.id === focusId)) {
      setFocusId(null);
    }
  }, [focusId, pending]);

  const message = current ? messageForContact(current, template, placeholder) : '';
  const customized = Boolean(current && hasCustomMessage(current));
  const canText = Boolean(current && current.phone.trim());
  const shortcutMode = sendMode === 'shortcut';
  const activeShortcutName = resolveShortcutName(shortcutName);
  const sendHref =
    current && canText
      ? shortcutMode
        ? buildShortcutUrl(shortcutName, current.phone, message)
        : buildSmsHref(current.phone, message, ios)
      : undefined;

  useEffect(() => {
    const el = messageRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 148)}px`;
  }, [message, current?.id]);

  function skip() {
    if (!current || pending.length < 2) return;
    const index = pending.findIndex((contact) => contact.id === current.id);
    const next = pending[(index + 1) % pending.length];
    if (next) setFocusId(next.id);
  }

  function onTextClick() {
    if (!current) return;
    setAwaitingId(current.id);
  }

  const awaiting = awaitingId
    ? contacts.find((contact) => contact.id === awaitingId)
    : undefined;

  return (
    <section className="page">
      <header className="page-header">
        <h1>Text Personal</h1>
        <p className="lede">
          {contacts.length === 0
            ? `Add people to ${listName}, then text them one at a time.`
            : pending.length === 0
              ? excludedPeople.length > 0
                ? `Everyone in ${listName} has been marked as sent or excluded.`
                : `Everyone in ${listName} has been marked as sent.`
              : `${pending.length} of ${contacts.length} left to text in ${listName}.`}
        </p>
      </header>

      {listSwitcher}

      {!seenSmsTip ? (
        <div className="banner">
          <p>
            {shortcutMode
              ? 'Tapping Text runs your Apple Shortcut with this person’s number and message. Confirm here after you return so you can move to the next person.'
              : 'Tapping Text opens your Messages app with the personalized note already filled in. You send it yourself — this app never sends a text on its own.'}
          </p>
          <button type="button" className="text-button" onClick={onDismissTip}>
            Got it
          </button>
        </div>
      ) : null}

      {contacts.length === 0 ? (
        <div className="empty-card">
          <p>Start by adding someone to text, or write your message template first.</p>
          <div className="toolbar">
            <button type="button" className="button button-primary" onClick={onAddPeople}>
              Add people
            </button>
            <button type="button" className="button button-secondary" onClick={onEditTemplate}>
              Edit template
            </button>
          </div>
        </div>
      ) : null}

      {contacts.length > 0 && pending.length === 0 ? (
        <div className="empty-card completion-card">
          <h2 className="completion-title">Everyone has been texted! 🎉</h2>
          <p>
            {excludedPeople.length > 0 && sent.length > 0
              ? `Everyone in ${listName} is marked as sent or excluded. Review the lists below, restore anyone you still need to text, or start over.`
              : excludedPeople.length > 0
                ? `Everyone in ${listName} is excluded from this round. Restore someone below, or start over.`
                : `Everyone in ${listName} is marked as sent. Review the list below, or start over.`}
          </p>
          {confirmReset ? (
            <div className="toolbar">
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                }}
              >
                Confirm reset
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" className="button button-secondary" onClick={() => setConfirmReset(true)}>
              Start the list over
            </button>
          )}
        </div>
      ) : null}

      {current ? (
        <article className="focus-card">
          <div className="focus-identity">
            <span
              className="avatar avatar-lg"
              style={{ background: avatarColor(current.id + current.name) }}
              aria-hidden="true"
            >
              {initials(current.name)}
            </span>
            <div>
              <h2 className="focus-name">{current.name || 'Untitled'}</h2>
              <p className="person-meta">
                {current.phone ? formatPhoneDisplay(current.phone) : 'Add a phone number first'}
              </p>
              {current.notes ? <p className="person-notes">{current.notes}</p> : null}
            </div>
          </div>

          <div className="message-editor">
            <div className="message-header">
              <label className="preview-label message-label" htmlFor="queue-message">
                Message
              </label>
              {customized ? (
                <>
                  <span className="pill pill-edited">Edited</span>
                  <button
                    type="button"
                    className="text-button message-reset"
                    onClick={() => onResetCustomMessage(current.id)}
                  >
                    Reset to template
                  </button>
                </>
              ) : null}
            </div>
            <textarea
              id="queue-message"
              ref={messageRef}
              className="queue-message"
              value={message}
              onChange={(event) => onCustomMessageChange(current.id, event.target.value)}
              rows={6}
              spellCheck
              autoCorrect="on"
              autoCapitalize="sentences"
              placeholder="Write a message for this person"
            />
          </div>

          {sendHref ? (
            <a className="button button-primary button-xl" href={sendHref} onClick={onTextClick}>
              Text {current.name || 'this person'}
            </a>
          ) : (
            <button type="button" className="button button-primary button-xl" disabled>
              Add a phone number to text
            </button>
          )}
          {shortcutMode ? (
            <p className="send-mode-hint">Sending via Shortcut: {activeShortcutName}</p>
          ) : null}

          <div className="toolbar">
            {pending.length > 1 ? (
              <button type="button" className="button button-secondary" onClick={skip}>
                Skip for now
              </button>
            ) : null}
            <button
              type="button"
              className="button button-secondary"
              onClick={() => onExclude(current.id)}
            >
              Exclude
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => onMarkMessaged(current.id, true)}
            >
              Mark as sent
            </button>
          </div>
        </article>
      ) : null}

      {pending.length > 1 ? (
        <div className="queue-list-wrap">
          <h3 className="list-heading">Up next</h3>
          <ul className="people-list compact">
            {pending
              .filter((contact) => contact.id !== current?.id)
              .map((contact) => (
                <li key={contact.id}>
                  <button
                    type="button"
                    className="person-row person-button"
                    onClick={() => setFocusId(contact.id)}
                  >
                    <span
                      className="avatar"
                      style={{ background: avatarColor(contact.id + contact.name) }}
                      aria-hidden="true"
                    >
                      {initials(contact.name)}
                    </span>
                    <span className="person-copy">
                      <span className="person-name">{contact.name || 'Untitled'}</span>
                      <span className="person-meta">
                        {contact.phone ? formatPhoneDisplay(contact.phone) : 'No phone number'}
                      </span>
                    </span>
                    <span className="row-action">Choose</span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      {sent.length > 0 ? (
        <details className="sent-details" open={pending.length === 0}>
          <summary>
            {sent.length} already marked as sent
          </summary>
          <ul className="people-list compact">
            {sent.map((contact) => (
              <li key={contact.id} className="person-row">
                <span className="person-copy">
                  <span className="person-name">
                    {contact.name}
                    <span className="pill pill-sent">Sent</span>
                  </span>
                </span>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => onMarkMessaged(contact.id, false)}
                >
                  Not yet
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {excludedPeople.length > 0 ? (
        <details className="sent-details" open={pending.length === 0}>
          <summary>
            {excludedPeople.length} excluded
          </summary>
          <ul className="people-list compact">
            {excludedPeople.map((contact) => (
              <li key={contact.id} className="person-row">
                <span className="person-copy">
                  <span className="person-name">
                    {contact.name}
                    <span className="pill pill-excluded">Excluded</span>
                  </span>
                </span>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => onRestore(contact.id)}
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {(sent.length > 0 || excludedPeople.length > 0) && pending.length > 0 && !confirmReset ? (
        <button type="button" className="text-button reset-link" onClick={() => setConfirmReset(true)}>
          Reset sent and excluded
        </button>
      ) : null}
      {confirmReset && pending.length > 0 ? (
        <div className="banner">
          Reset sent and excluded people for this list?
          <div className="toolbar">
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                onResetAll();
                setConfirmReset(false);
              }}
            >
              Reset
            </button>
            <button type="button" className="button button-secondary" onClick={() => setConfirmReset(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {awaiting ? (
        <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sent-confirm-title">
          <div className="sheet-card">
            <h2 id="sent-confirm-title">Did you send the text to {awaiting.name}?</h2>
            <p className="lede">If you did, they&apos;ll be marked as sent so you can move to the next person.</p>
            <div className="sheet-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setAwaitingId(null)}
              >
                Not yet
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  onMarkMessaged(awaiting.id, true);
                  setAwaitingId(null);
                }}
              >
                Mark as sent
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
