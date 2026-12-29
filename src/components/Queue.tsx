import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { avatarColor, formatContactLabel, initials, messageSnippet } from '../lib/format';
import { hasCustomMessage, messageForContact } from '../lib/message';
import { isIOS } from '../lib/platform';
import {
  buildShortcutBatchUrl,
  buildSmsHref,
  formatPhoneDisplay,
  resolveShortcutName,
  type ShortcutBatchMessage,
} from '../lib/sms';
import type { Contact, SendMode } from '../lib/types';

type Props = {
  contacts: Contact[];
  excludedIds: string[];
  queuedIds: string[];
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
  onQueue: (id: string) => void;
  onUnqueue: (id: string) => void;
  onMarkQueuedSent: () => void;
  onCustomMessageChange: (id: string, message: string) => void;
  onResetCustomMessage: (id: string) => void;
  onAddPeople: () => void;
  onEditTemplate: () => void;
};

function batchMessagesFor(
  contacts: Contact[],
  queuedIds: string[],
  template: string,
  placeholder: string,
): ShortcutBatchMessage[] {
  const byId = new Map(contacts.map((contact) => [contact.id, contact]));
  const messages: ShortcutBatchMessage[] = [];
  for (const id of queuedIds) {
    const contact = byId.get(id);
    if (!contact || !contact.phone.trim()) continue;
    messages.push({
      phone: contact.phone,
      body: messageForContact(contact, template, placeholder),
    });
  }
  return messages;
}

export function Queue({
  contacts,
  excludedIds,
  queuedIds,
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
  onQueue,
  onUnqueue,
  onMarkQueuedSent,
  onCustomMessageChange,
  onResetCustomMessage,
  onAddPeople,
  onEditTemplate,
}: Props) {
  const ios = useMemo(() => isIOS(), []);
  const excluded = useMemo(() => new Set(excludedIds ?? []), [excludedIds]);
  const queued = useMemo(() => new Set(queuedIds ?? []), [queuedIds]);
  const shortcutMode = sendMode === 'shortcut';
  const pending = contacts.filter((contact) => {
    if (contact.messaged || excluded.has(contact.id)) return false;
    if (shortcutMode && queued.has(contact.id)) return false;
    return true;
  });
  const queuedPeople = (queuedIds ?? [])
    .map((id) => contacts.find((contact) => contact.id === id))
    .filter((contact): contact is Contact => {
      if (!contact) return false;
      return !contact.messaged && !excluded.has(contact.id);
    });
  const sent = contacts.filter((contact) => contact.messaged && !excluded.has(contact.id));
  const excludedPeople = contacts.filter((contact) => excluded.has(contact.id));
  const messageRef = useRef<HTMLTextAreaElement>(null);

  const [focusId, setFocusId] = useState<string | null>(null);
  const [awaitingId, setAwaitingId] = useState<string | null>(null);
  const [awaitingBatch, setAwaitingBatch] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [clipboardError, setClipboardError] = useState(false);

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
  const activeShortcutName = resolveShortcutName(shortcutName);
  const smsHref =
    current && canText && !shortcutMode ? buildSmsHref(current.phone, message, ios) : undefined;
  const batchMessages = batchMessagesFor(queuedPeople, queuedPeople.map((c) => c.id), template, placeholder);
  const batchLaunch =
    shortcutMode && batchMessages.length > 0
      ? buildShortcutBatchUrl(shortcutName, batchMessages)
      : null;
  const reviewComplete = contacts.length > 0 && pending.length === 0;
  const batchReady = shortcutMode && queuedPeople.length > 0;
  const sendAllLabel = `Send all ${queuedPeople.length} ${queuedPeople.length === 1 ? 'text' : 'texts'} via Shortcut`;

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

  function queueCurrent() {
    if (!current || !canText) return;
    onQueue(current.id);
    setFocusId(null);
  }

  function beginBatchSend() {
    setClipboardError(false);
    setAwaitingBatch(true);
  }

  async function copyBatchPayload() {
    if (!batchLaunch || batchLaunch.input !== 'clipboard') return;
    try {
      await navigator.clipboard.writeText(batchLaunch.payload);
    } catch {
      setClipboardError(true);
      setAwaitingBatch(false);
    }
  }

  const awaiting = awaitingId
    ? contacts.find((contact) => contact.id === awaitingId)
    : undefined;

  const remainingToText = contacts.filter(
    (contact) => !contact.messaged && !excluded.has(contact.id),
  ).length;

  return (
    <section className="page">
      <header className="page-header">
        <h1>Text Personal</h1>
        <p className="lede">
          {contacts.length === 0
            ? shortcutMode
              ? `Add people to ${listName}, review each note, then send the batch once.`
              : `Add people to ${listName}, then text them one at a time.`
            : remainingToText === 0
              ? excludedPeople.length > 0
                ? `Everyone in ${listName} has been marked as sent or excluded.`
                : `Everyone in ${listName} has been marked as sent.`
              : shortcutMode
                ? queuedPeople.length > 0
                  ? `${pending.length} left to review in ${listName}. ${queuedPeople.length} ready to send.`
                  : `${pending.length} of ${contacts.length} left to review in ${listName}.`
                : `${pending.length} of ${contacts.length} left to text in ${listName}.`}
        </p>
      </header>

      {listSwitcher}

      {!seenSmsTip ? (
        <div className="banner">
          <p>
            {shortcutMode
              ? 'Review each person, then queue their text. When you finish the list, send the whole batch once with your Apple Shortcut — no bouncing back and forth for every contact.'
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

      {reviewComplete && batchReady ? (
        <div className="empty-card completion-card batch-ready-card">
          <h2 className="completion-title">
            Ready to send {queuedPeople.length} {queuedPeople.length === 1 ? 'text' : 'texts'}
          </h2>
          <p>
            Everyone left in {listName} is in the Ready to send batch. Launch your Shortcut
            once, then confirm here when you return.
          </p>
          {batchLaunch ? (
            <a
              className="button button-primary button-xl"
              href={batchLaunch.url}
              onClick={() => {
                beginBatchSend();
                if (batchLaunch.input === 'clipboard') void copyBatchPayload();
              }}
            >
              {sendAllLabel}
            </a>
          ) : null}
          {batchLaunch?.input === 'clipboard' ? (
            <p className="send-mode-hint">
              This batch is large, so the JSON is copied to the clipboard for the Shortcut.
            </p>
          ) : null}
          {clipboardError ? (
            <p className="field-warn">Could not copy the batch to the clipboard. Try again.</p>
          ) : null}
          <p className="send-mode-hint">Sending via Shortcut: {activeShortcutName}</p>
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

      {reviewComplete && !batchReady ? (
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
              <h2 className="focus-name">{formatContactLabel(current.name, current.nickname)}</h2>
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

          {shortcutMode ? (
            canText ? (
              <button type="button" className="button button-primary button-xl" onClick={queueCurrent}>
                Queue text for {current.name || 'this person'}
              </button>
            ) : (
              <button type="button" className="button button-primary button-xl" disabled>
                Add a phone number to text
              </button>
            )
          ) : smsHref ? (
            <a className="button button-primary button-xl" href={smsHref} onClick={onTextClick}>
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
                      <span className="person-name">{formatContactLabel(contact.name, contact.nickname)}</span>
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

      {shortcutMode && queuedPeople.length > 0 ? (
        <details className="sent-details queued-details" open>
          <summary>Ready to send ({queuedPeople.length})</summary>
          <ul className="people-list compact">
            {queuedPeople.map((contact) => {
              const body = messageForContact(contact, template, placeholder);
              return (
                <li key={contact.id} className="person-row queued-row">
                  <span className="person-copy">
                    <span className="person-name">
                      {formatContactLabel(contact.name, contact.nickname)}
                      <span className="pill pill-queued">Queued</span>
                    </span>
                    <span className="person-meta queued-snippet">{messageSnippet(body)}</span>
                  </span>
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => onUnqueue(contact.id)}
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
          {!reviewComplete && batchLaunch ? (
            <a
              className="button button-primary queued-send-all"
              href={batchLaunch.url}
              onClick={() => {
                beginBatchSend();
                if (batchLaunch.input === 'clipboard') void copyBatchPayload();
              }}
            >
              {sendAllLabel}
            </a>
          ) : null}
        </details>
      ) : null}

      {sent.length > 0 ? (
        <details className="sent-details" open={pending.length === 0 && queuedPeople.length === 0}>
          <summary>
            {sent.length} already marked as sent
          </summary>
          <ul className="people-list compact">
            {sent.map((contact) => (
              <li key={contact.id} className="person-row">
                <span className="person-copy">
                  <span className="person-name">
                    {formatContactLabel(contact.name, contact.nickname)}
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
        <details className="sent-details" open={pending.length === 0 && queuedPeople.length === 0}>
          <summary>
            {excludedPeople.length} excluded
          </summary>
          <ul className="people-list compact">
            {excludedPeople.map((contact) => (
              <li key={contact.id} className="person-row">
                <span className="person-copy">
                  <span className="person-name">
                    {formatContactLabel(contact.name, contact.nickname)}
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

      {(sent.length > 0 || excludedPeople.length > 0 || queuedPeople.length > 0) &&
      pending.length > 0 &&
      !confirmReset ? (
        <button type="button" className="text-button reset-link" onClick={() => setConfirmReset(true)}>
          Reset sent, queued, and excluded
        </button>
      ) : null}
      {confirmReset && pending.length > 0 ? (
        <div className="banner">
          Reset sent, queued, and excluded people for this list?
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

      {awaitingBatch && queuedPeople.length > 0 ? (
        <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="batch-confirm-title">
          <div className="sheet-card">
            <h2 id="batch-confirm-title">
              Did all {queuedPeople.length} {queuedPeople.length === 1 ? 'text' : 'texts'} send?
            </h2>
            <p className="lede">
              If they did, everyone in the Ready to send batch will be marked as sent.
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setAwaitingBatch(false)}
              >
                Not yet, keep queued
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  onMarkQueuedSent();
                  setAwaitingBatch(false);
                }}
              >
                Yes, mark all {queuedPeople.length} sent
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
