import { personalize } from '../lib/template';

type Props = {
  template: string;
  placeholder: string;
  previewName: string;
  onTemplateChange: (value: string) => void;
  onPlaceholderChange: (value: string) => void;
};

export function TemplateEditor({
  template,
  placeholder,
  previewName,
  onTemplateChange,
  onPlaceholderChange,
}: Props) {
  const token = placeholder.trim() || 'name';
  const preview = personalize(template, previewName, token);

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
          Use <code>{`<${token}>`}</code> or <code>{`{{${token}}}`}</code> in your
          message. Matching is case-insensitive, so <code>{`<${token}>`}</code> and{' '}
          <code>{`<${token.toUpperCase()}>`}</code> both work.
        </span>
      </label>

      <label className="field">
        <span className="field-label">Message</span>
        <textarea
          className="input textarea"
          value={template}
          onChange={(event) => onTemplateChange(event.target.value)}
          rows={8}
          placeholder={`Hi <${token}>,\n\nI wanted to reach out personally.`}
        />
      </label>

      <div className="preview-card">
        <div className="preview-label">Live preview for {previewName}</div>
        <pre className="preview-body">{preview || 'Your message will show up here.'}</pre>
      </div>
    </section>
  );
}
