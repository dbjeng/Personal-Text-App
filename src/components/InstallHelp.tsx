import { useState } from 'react';
import { isAndroid, isIOS, isStandalone } from '../lib/platform';
import { buildShortcutBatchUrl, resolveShortcutName } from '../lib/sms';
import type { SendMode, ThemePreference } from '../lib/types';

const TEST_SHORTCUT_BODY = 'Test from Text Personal';

type Props = {
  theme: ThemePreference;
  sendMode: SendMode;
  shortcutName: string;
  onThemeChange: (theme: ThemePreference) => void;
  onSendModeChange: (mode: SendMode) => void;
  onShortcutNameChange: (name: string) => void;
};

export function InstallHelp({
  theme,
  sendMode,
  shortcutName,
  onThemeChange,
  onSendModeChange,
  onShortcutNameChange,
}: Props) {
  const installed = isStandalone();
  const ios = isIOS();
  const android = isAndroid();
  const shortcutMode = sendMode === 'shortcut';
  const activeShortcutName = resolveShortcutName(shortcutName);
  const [testPhone, setTestPhone] = useState('');
  const canTestShortcut = Boolean(testPhone.trim());
  const testLaunch = canTestShortcut
    ? buildShortcutBatchUrl(shortcutName, [{ phone: testPhone, body: TEST_SHORTCUT_BODY }])
    : undefined;
  const testHref = testLaunch?.url;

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
        {shortcutMode ? (
          <p>
            Apple Shortcut mode lets you review every person in Text Personal first.
            Queue each note, then tap <strong>Send all</strong> once. The app launches{' '}
            <strong>{activeShortcutName}</strong> with a JSON list of numbers and
            personalized messages. The Shortcut sends from your own number. You
            confirm here after you return.
          </p>
        ) : (
          <p>
            The Text button opens your phone&apos;s Messages app with the number and
            personalized text already filled in. You review it and tap Send yourself.
            Nothing is sent in the background, and there is no bulk send.
          </p>
        )}
      </article>

      <fieldset className="help-card theme-fieldset send-mode-fieldset">
        <legend>Sending mode</legend>
        <div className="segmented" role="radiogroup" aria-label="Sending mode">
          <label className={sendMode === 'sms' ? 'segmented-option is-active' : 'segmented-option'}>
            <input
              type="radio"
              name="send-mode"
              value="sms"
              checked={sendMode === 'sms'}
              onChange={() => onSendModeChange('sms')}
            />
            Messages app
          </label>
          <label className={sendMode === 'shortcut' ? 'segmented-option is-active' : 'segmented-option'}>
            <input
              type="radio"
              name="send-mode"
              value="shortcut"
              checked={sendMode === 'shortcut'}
              onChange={() => onSendModeChange('shortcut')}
            />
            Apple Shortcut
          </label>
        </div>

        {shortcutMode ? (
          <div className="shortcut-setup">
            <label className="field">
              <span className="field-label">Shortcut name</span>
              <input
                className="input shortcut-name-input"
                value={shortcutName}
                onChange={(event) => onShortcutNameChange(event.target.value)}
                placeholder="Text Personal Send"
                autoCapitalize="words"
                autoCorrect="off"
                spellCheck={false}
              />
              <span className="field-hint">
                Must match the name of the shortcut in Apple&apos;s Shortcuts app.
              </span>
            </label>

            <div>
              <h3 className="shortcut-setup-title">Set up the shortcut once on iPhone</h3>
              <p className="field-hint">
                One shortcut handles both the test below and batch sending. Follow
                these steps exactly so Shortcuts does not auto-chain the wrong
                variable.
              </p>
              <ol className="steps shortcut-steps">
                <li>
                  Open <strong>Shortcuts</strong>, tap <strong>+</strong>, and name it{' '}
                  <strong>{activeShortcutName}</strong>.
                </li>
                <li>
                  Add <strong>Get Dictionary from Input</strong>. Tap{' '}
                  <strong>Input</strong> and pick <strong>Shortcut Input</strong>.
                </li>
                <li>
                  Add <strong>Get Dictionary Value</strong>. Set Key to{' '}
                  <code>messages</code> in <strong>Dictionary</strong>.
                </li>
                <li>
                  Add <strong>Repeat with Each</strong>. Make sure it says{' '}
                  <strong>Repeat with each item in Dictionary Value</strong>.
                </li>
                <li>
                  Inside the Repeat block, add these three actions:
                  <ol className="steps shortcut-inner-steps">
                    <li>
                      <strong>Get Dictionary Value</strong>: Key = <code>phone</code>,
                      Dictionary = <strong>Repeat Item</strong>.
                    </li>
                    <li>
                      <strong>Get Dictionary Value</strong>: Key = <code>body</code>,
                      Dictionary = <strong>Repeat Item</strong>. Important: tap the
                      blue variable and change it from <strong>Dictionary Value</strong>{' '}
                      to <strong>Repeat Item</strong>.
                    </li>
                    <li>
                      <strong>Send Message</strong>: tap <strong>Message</strong> →{' '}
                      <strong>Select Variable</strong> → pick the{' '}
                      <strong>Dictionary Value</strong> under <code>body</code>. Tap{' '}
                      <strong>Recipients</strong> → <strong>Select Variable</strong> →
                      pick the <strong>Dictionary Value</strong> under{' '}
                      <code>phone</code>. Tap <strong>&gt;</strong> and turn{' '}
                      <strong>Show When Run</strong> off.
                    </li>
                  </ol>
                </li>
                <li>
                  Make sure <strong>End Repeat</strong> is at the bottom, then test
                  with your own number below.
                </li>
              </ol>
            </div>

            <div className="shortcut-test">
              <h3 className="shortcut-setup-title">Test Shortcut</h3>
              <p className="field-hint">
                Send a harmless test message to your own number before texting a
                list. The test uses the same JSON format as a real batch:{' '}
                <code>{'{"messages":[{"phone":"...","body":"Test from Text Personal"}]}'}</code>.
              </p>
              <label className="field">
                <span className="field-label">Your phone number</span>
                <input
                  className="input shortcut-test-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={testPhone}
                  onChange={(event) => setTestPhone(event.target.value)}
                  placeholder="(415) 555-0142"
                />
              </label>
              {testHref ? (
                <a className="button button-secondary" href={testHref}>
                  Send test text
                </a>
              ) : (
                <button type="button" className="button button-secondary" disabled>
                  Send test text
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="field-hint send-mode-hint-install">
            Messages app is the default. Switch to Apple Shortcut if you want iPhone
            texts to send from your own number without the compose screen.
          </p>
        )}
      </fieldset>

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
