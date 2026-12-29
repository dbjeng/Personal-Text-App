import { useRef } from 'react';
import {
  extractFirstName,
  personalize,
  templateHasPlaceholder,
} from '../lib/template';

type Props = {
  template: string;
  placeholder: string;
  previewName: string;
  previewNickname?: string;
  onTemplateChange: (value: string) => void;
  onPlaceholderChange: (value: string) => void;
};

export function TemplateEditor({
  template,
  placeholder,
  previewName,
  previewNickname = '',
  onTemplateChange,
  onPlaceholderChange,
}: Props) {
  const token = placeholder.trim() || 'name';
  const preview = personalize(template, previewName, token, previewNickname);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const selectionRef = useRef({ start: 0, end: 0 });
  const placedCursorRef = useRef(false);
  const missingPlaceholder =
    template.trim().length > 0 && !templateHasPlaceholder(template, token);

  function rememberSelection() {
    const el = textareaRef.current;
    if (!el) return;
    selectionRef.current = { start: el.selectionStart, end: el.selectionEnd };
    placedCursorRef.current = true;
  }

  function insertToken(inserted: string) {
    const current = template;
    let start = current.length;
    let end = current.length;
    if (placedCursorRef.current) {
      start = selectionRef.current.start;
      end = selectionRef.current.end;
    } else if (current && !/\s$/.test(current)) {
      const next = `${current} ${inserted}`;
      onTemplateChange(next);
      const caret = next.length;
      selectionRef.current = { start: caret, end: caret };
      placedCursorRef.current = true;
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        el?.focus();
        el?.setSelectionRange(caret, caret);
      });
      return;
    }

    const prefix =
      start > 0 && !/\s/.test(current[start - 1] ?? '') ? ' ' : '';
    const chunk = `${prefix}${inserted}`;
    const next = current.slice(0, start) + chunk + current.slice(end);
    onTemplateChange(next);
    const caret = start + chunk.length;
    selectionRef.current = { start: caret, end: caret };
    placedCursorRef.current = true;
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }

  return (
    <section className="page">
      <header className="page-header">
        <h1>Template</h1>
        <p className="lede">
          Write the message once. Each person gets a copy with their name filled in.
          This app never sends it for you.
        </p>
      </header>

      <label className="field">
        <span className="field-label">Placeholder word</span>
        <input
          className="input"
          value={placeholder}
          onChange={(event) => onPlaceholderChange(event.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-describedby="placeholder-help"
        />
        <span id="placeholder-help" className="field-hint">
          Use <code>{`<${token}>`}</code> or <code>{`{{${token}}}`}</code> for the
          full name, <code>{'<first_name>'}</code> / <code>{'{{first_name}}'}</code>{' '}
          for just the first name, or <code>{'<nickname>'}</code> /{' '}
          <code>{'{{nickname}}'}</code> for a nickname. If someone has no nickname,{' '}
          <code>{'<nickname>'}</code> falls back to their first name. Matching is
          case-insensitive, so <code>{`<${token}>`}</code> and{' '}
          <code>{`<${token.toUpperCase()}>`}</code> both work.
        </span>
      </label>

      <div className="field">
        <label className="field-label" htmlFor="template-message">
          Message
        </label>
        <div className="token-chips" role="group" aria-label="Insert placeholder">
          <button
            type="button"
            className="token-chip"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => insertToken('<first_name>')}
          >
            + {'<first_name>'}
          </button>
          <button
            type="button"
            className="token-chip"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => insertToken('<nickname>')}
          >
            + {'<nickname>'}
          </button>
          <button
            type="button"
            className="token-chip"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => insertToken(`<${token}>`)}
          >
            + {`<${token}>`}
          </button>
        </div>
        <textarea
          id="template-message"
          ref={textareaRef}
          className="input textarea"
          value={template}
          onChange={(event) => {
            onTemplateChange(event.target.value);
            rememberSelection();
          }}
          onSelect={rememberSelection}
          onKeyUp={rememberSelection}
          onClick={rememberSelection}
          onFocus={rememberSelection}
          onBlur={rememberSelection}
          rows={8}
          placeholder={`Hi <${token}>,\n\nI wanted to reach out personally.`}
        />
        {missingPlaceholder ? (
          <span className="field-hint field-warn">
            Add <code>{`<${token}>`}</code>, <code>{'<first_name>'}</code>, or{' '}
            <code>{'<nickname>'}</code> so each person gets their name in the message.
          </span>
        ) : null}
      </div>

      <div className="preview-card">
        <div className="preview-label">
          Live preview for {previewName}
          {previewNickname.trim() ? ` · "${previewNickname.trim()}"` : ''}
        </div>
        <pre className="preview-body">{preview || 'Your message will show up here.'}</pre>
        <p className="field-hint nickname-fallback-note">
          {previewNickname.trim()
            ? `<nickname> uses "${previewNickname.trim()}" for this person.`
            : `<nickname> falls back to the first name when a nickname is empty — here that is ${extractFirstName(previewName) || 'their first name'}.`}
        </p>
      </div>
    </section>
  );
}
