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

/**
 * Build an Apple Shortcuts URL that runs a named shortcut with a JSON
 * payload `{ phone, body }` as text input. Phone numbers are normalized
 * so international `+` prefixes survive encoding.
 *
 * Blank or whitespace-only shortcut names fall back to `Text Personal Send`.
 */
export function buildShortcutUrl(shortcutName: string, phone: string, body: string): string {
  const name = resolveShortcutName(shortcutName);
  const payload = JSON.stringify({ phone: normalizePhone(phone), body });
  return `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(payload)}`;
}
