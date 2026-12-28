import { isAndroid, isIOS, isStandalone } from '../lib/platform';
import type { ThemePreference } from '../lib/types';

type Props = {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
};

export function InstallHelp({ theme, onThemeChange }: Props) {
  const installed = isStandalone();
  const ios = isIOS();
  const android = isAndroid();

  return (
    <section className="page">
      <header className="page-header">
        <h1>Install</h1>
        <p className="lede">
          Add Text Personal to your home screen so it opens like a phone app. Your
          template and people stay on this device only.
        </p>
      </header>

      {installed ? (
        <div className="banner banner-success" role="status">
          This copy is already running from your home screen.
        </div>
      ) : (
        <div className="banner" role="status">
          You&apos;re viewing this in a browser. Follow the steps below for your
          phone.
        </div>
      )}

      <article className="help-card">
        <h2>iPhone or iPad</h2>
        <ol className="steps">
          <li>Open this page in Safari (not Chrome or an in-app browser).</li>
          <li>
            Tap the <strong>Share</strong> button (the square with an arrow pointing
            up).
          </li>
          <li>
            Scroll and tap <strong>Add to Home Screen</strong>, then Add.
          </li>
        </ol>
        {ios && !installed ? (
          <p className="field-hint">It looks like you&apos;re on an iPhone or iPad.</p>
        ) : null}
      </article>

      <article className="help-card">
        <h2>Android</h2>
        <ol className="steps">
          <li>Open this page in Chrome.</li>
          <li>
            If you see an <strong>Install</strong> or <strong>Add to Home screen</strong>{' '}
            banner, tap it.
          </li>
          <li>
            Otherwise tap the three-dot menu and choose <strong>Install app</strong> or{' '}
            <strong>Add to Home screen</strong>.
          </li>
        </ol>
        {android && !installed ? (
          <p className="field-hint">It looks like you&apos;re on Android.</p>
        ) : null}
      </article>

      <article className="help-card">
        <h2>How sending works</h2>
        <p>
          The Text button opens your phone&apos;s Messages app with the number and
          personalized text already filled in. You review it and tap Send yourself.
          Nothing is sent in the background, and there is no bulk send.
        </p>
      </article>

      <fieldset className="help-card theme-fieldset">
        <legend>Appearance</legend>
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {(['system', 'light', 'dark'] as const).map((value) => (
            <label key={value} className={theme === value ? 'segmented-option is-active' : 'segmented-option'}>
              <input
                type="radio"
                name="theme"
                value={value}
                checked={theme === value}
                onChange={() => onThemeChange(value)}
              />
              {value === 'system' ? 'System' : value === 'light' ? 'Light' : 'Dark'}
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
