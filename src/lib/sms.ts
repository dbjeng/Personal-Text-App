import { DEFAULT_SHORTCUT_NAME } from './types';

export { DEFAULT_SHORTCUT_NAME };

/**
 * Normalize a phone number for an sms: URI.
 * Keeps a leading + for international numbers. A leading 00 is treated
 * as the international prefix and converted to +. Other punctuation is stripped.
 */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  let international = false;
  let rest = trimmed;

  if (rest.startsWith('+')) {
    international = true;
    rest = rest.slice(1);
  } else if (rest.startsWith('00')) {
    international = true;
    rest = rest.slice(2);
  }

  const digits = rest.replace(/\D/g, '');
  if (!digits) return '';
  return international ? `+${digits}` : digits;
}

export function formatPhoneDisplay(raw: string): string {
  const normalized = normalizePhone(raw);
  if (!normalized) return raw.trim();

  const plus = normalized.startsWith('+');
  const digits = plus ? normalized.slice(1) : normalized;

  if (digits.length === 10) {
    return `${plus ? '+' : ''}(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return normalized;
}

export function phoneDigitCount(raw: string): number {
  return normalizePhone(raw).replace(/\D/g, '').length;
}

/**
 * Build an sms: URI that opens the native Messages app with the
 * number and body filled in. The app never sends the message itself.
 *
 * iOS uses `sms:NUMBER&body=...` (ampersand, no ?).
 * Android (and others) use `sms:NUMBER?body=...`.
 */
export function buildSmsHref(phone: string, body: string, ios: boolean): string {
  const number = normalizePhone(phone);
  const encoded = encodeURIComponent(body);
  return ios ? `sms:${number}&body=${encoded}` : `sms:${number}?body=${encoded}`;
}

/** Use the saved Shortcut name, or the default when it is blank. */
export function resolveShortcutName(shortcutName: string): string {
  return shortcutName.trim() || DEFAULT_SHORTCUT_NAME;
}

/** One personalized text in the unified Apple Shortcut payload. */
export interface ShortcutBatchMessage {
  phone: string;
  body: string;
}

/** Unified Shortcut Input: `{ "messages": [{ "phone", "body" }, ...] }`. */
export interface ShortcutBatchPayload {
  messages: ShortcutBatchMessage[];
}

/**
 * Use `input=text` while the Shortcuts URL stays at or under this length.
 * Longer batches copy JSON to the clipboard and launch `input=clipboard`.
 */
export const SHORTCUT_TEXT_URL_MAX_LENGTH = 6000;

export interface ShortcutBatchLaunch {
  url: string;
  payload: string;
  input: 'text' | 'clipboard';
}

/** Build the JSON string Apple Shortcuts receives as Shortcut Input. */
export function buildShortcutBatchPayload(messages: ShortcutBatchMessage[]): string {
  const payload: ShortcutBatchPayload = {
    messages: messages.map((message) => ({
      phone: normalizePhone(message.phone),
      body: message.body,
    })),
  };
  return JSON.stringify(payload);
}

function shortcutRunUrl(shortcutName: string, query: string): string {
  const name = resolveShortcutName(shortcutName);
  return `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&${query}`;
}

/** Shortcuts URL that passes JSON as `input=text`. */
export function buildShortcutTextUrl(shortcutName: string, payload: string): string {
  return shortcutRunUrl(
    shortcutName,
    `input=text&text=${encodeURIComponent(payload)}`,
  );
}

/** Shortcuts URL that reads the same JSON from the clipboard. */
export function buildShortcutClipboardUrl(shortcutName: string): string {
  return shortcutRunUrl(shortcutName, 'input=clipboard');
}

/**
 * Build a Shortcuts launch for one or more messages.
 *
 * Uses `input=text` when the resulting URL is `<= 6000` characters.
 * Otherwise the caller should copy `payload` to the clipboard and open
 * the `input=clipboard` URL. Both paths pass the same Shortcut Input.
 *
 * Blank or whitespace-only shortcut names fall back to `Text Personal Send`.
 */
export function buildShortcutBatchUrl(
  shortcutName: string,
  messages: ShortcutBatchMessage[],
): ShortcutBatchLaunch {
  const payload = buildShortcutBatchPayload(messages);
  const textUrl = buildShortcutTextUrl(shortcutName, payload);
  if (textUrl.length <= SHORTCUT_TEXT_URL_MAX_LENGTH) {
    return { url: textUrl, payload, input: 'text' };
  }
  return {
    url: buildShortcutClipboardUrl(shortcutName),
    payload,
    input: 'clipboard',
  };
}

/**
 * Build an Apple Shortcuts URL for a single `{ phone, body }` message,
 * wrapped in the unified `{ messages: [...] }` payload.
 *
 * Kept as a convenience for one-message launches such as Test Shortcut.
 */
export function buildShortcutUrl(shortcutName: string, phone: string, body: string): string {
  return buildShortcutBatchUrl(shortcutName, [{ phone, body }]).url;
}
