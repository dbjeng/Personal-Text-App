export interface VCardContact {
  name: string;
  phone: string;
  notes: string;
  nickname: string;
}

export interface VCardParseResult {
  contacts: VCardContact[];
  /** Number of vCard entries found in the file. */
  total: number;
  /** Entries skipped because they had no usable phone number. */
  skippedNoPhone: number;
}

interface Property {
  group: string | null;
  name: string;
  params: string[];
  value: string;
}

/** Unfold folded lines: a CRLF/LF followed by a single space or tab continues the previous line. */
export function unfoldLines(text: string): string[] {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const unfolded = normalized.replace(/\n[ \t]/g, '');
  return unfolded.split('\n');
}

function decodeQuotedPrintable(value: string): string {
  // Remove QP soft line breaks ("=" at end of a physical line) if any survived unfolding.
  const joined = value.replace(/=\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i++) {
    const char = joined[i];
    if (char === '=' && /^[0-9A-Fa-f]{2}$/.test(joined.slice(i + 1, i + 3))) {
      bytes.push(parseInt(joined.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const code = char.charCodeAt(0);
      if (code < 128) {
        bytes.push(code);
      } else {
        for (const b of new TextEncoder().encode(char)) bytes.push(b);
      }
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    // Fall back to Latin-1, common in older vCard 2.1 exports.
    return bytes.map((b) => String.fromCharCode(b)).join('');
  }
}

/** Unescape vCard text values: \n, \N, \, \; \\ */
export function unescapeValue(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === '\\' && i + 1 < value.length) {
      const next = value[i + 1];
      if (next === 'n' || next === 'N') out += '\n';
      else out += next;
      i += 1;
    } else {
      out += char;
    }
  }
  return out;
}

/** Split a structured value on unescaped separators. */
function splitUnescaped(value: string, separator: string): string[] {
  const parts: string[] = [];
  let current = '';
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === '\\' && i + 1 < value.length) {
      current += char + value[i + 1];
      i += 1;
    } else if (char === separator) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
}

/** Find the colon that separates parameters from the value, skipping quoted params. */
function findValueColon(line: string): number {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') inQuotes = !inQuotes;
    else if (char === ':' && !inQuotes) return i;
  }
  return -1;
}

function parseProperty(line: string): Property | null {
  const colon = findValueColon(line);
  if (colon === -1) return null;
  const left = line.slice(0, colon);
  let value = line.slice(colon + 1);

  const segments = left.split(';');
  let namePart = segments[0].trim();
  const params = segments.slice(1).map((p) => p.trim()).filter(Boolean);

  let group: string | null = null;
  const dot = namePart.indexOf('.');
  if (dot > 0) {
    group = namePart.slice(0, dot).toLowerCase();
    namePart = namePart.slice(dot + 1);
  }
  const name = namePart.toUpperCase();

  const quotedPrintable = params.some((p) => /^(ENCODING=)?QUOTED-PRINTABLE$/i.test(p));
  if (quotedPrintable) value = decodeQuotedPrintable(value);

  return { group, name, params, value };
}

function paramTokens(params: string[]): string[] {
  const tokens: string[] = [];
  for (const param of params) {
    const eq = param.indexOf('=');
    const raw = eq === -1 ? param : param.slice(eq + 1);
    for (const piece of raw.split(',')) {
      const token = piece.replace(/^"|"$/g, '').trim().toLowerCase();
      if (token) tokens.push(token);
    }
  }
  return tokens;
}

function cleanLabel(label: string): string {
  return unescapeValue(label)
    .replace(/_\$!</g, '')
    .replace(/>!\$_/g, '')
    .trim()
    .toLowerCase();
}

interface PhoneCandidate {
  number: string;
  score: number;
  fax: boolean;
  order: number;
}

function normalizeTelValue(value: string): string {
  let v = value.trim();
  if (/^tel:/i.test(v)) v = v.slice(4);
  try {
    v = decodeURIComponent(v);
  } catch {
    // leave as-is if it isn't valid percent-encoding
  }
  return v.trim();
}

function isUsablePhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 3;
}

function scorePhone(tokens: string[], label: string): { score: number; fax: boolean } {
  const all = [...tokens, ...label.split(/\s+/)].filter(Boolean);
  const has = (word: string) => all.some((t) => t === word || t.includes(word));
  const fax = has('fax');
  let score = 10;
  if (has('iphone')) score = 50;
  else if (has('cell') || has('mobile')) score = 40;
  if (tokens.includes('pref') || label.includes('pref')) score += 5;
  if (score === 10 && (has('home') || has('work'))) score = 5;
  if (fax) score = 0;
  return { score, fax };
}

function nameFromN(value: string): string {
  const parts = splitUnescaped(value, ';').map((p) => unescapeValue(p).trim());
  const [family = '', given = '', additional = '', prefix = '', suffix = ''] = parts;
  return [prefix, given, additional, family, suffix].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/** First non-empty comma-separated nickname, after unescaping. */
export function nicknameFromVCardValue(value: string): string {
  for (const part of splitUnescaped(value, ',')) {
    const nick = unescapeValue(part).trim();
    if (nick) return nick;
  }
  return '';
}

function nicknameFromProps(props: Property[]): string {
  for (const prop of props) {
    if (prop.name !== 'NICKNAME') continue;
    const nick = nicknameFromVCardValue(prop.value);
    if (nick) return nick;
  }
  return '';
}

function buildContact(props: Property[]): { name: string; phone: string; notes: string; nickname: string } {
  const labels = new Map<string, string>();
  for (const prop of props) {
    if (prop.name === 'X-ABLABEL' && prop.group) {
      labels.set(prop.group, cleanLabel(prop.value));
    }
  }

  const fn = props.find((p) => p.name === 'FN');
  let name = fn ? unescapeValue(fn.value).trim() : '';
  if (!name) {
    const n = props.find((p) => p.name === 'N');
    if (n) name = nameFromN(n.value);
  }
  if (!name) {
    const org = props.find((p) => p.name === 'ORG');
    if (org) name = unescapeValue(splitUnescaped(org.value, ';')[0] ?? '').trim();
  }

  const candidates: PhoneCandidate[] = [];
  let order = 0;
  for (const prop of props) {
    if (prop.name !== 'TEL') continue;
    const number = normalizeTelValue(prop.value);
    if (!isUsablePhone(number)) continue;
    const tokens = paramTokens(prop.params);
    const label = prop.group ? labels.get(prop.group) ?? '' : '';
    const { score, fax } = scorePhone(tokens, label);
    candidates.push({ number, score, fax, order: order++ });
  }

  const nonFax = candidates.filter((c) => !c.fax);
  const pool = nonFax.length > 0 ? nonFax : candidates;
  pool.sort((a, b) => b.score - a.score || a.order - b.order);
  const phone = pool[0]?.number ?? '';

  const note = props.find((p) => p.name === 'NOTE');
  const notes = note ? unescapeValue(note.value).trim() : '';
  const nickname = nicknameFromProps(props);

  return { name, phone, notes, nickname };
}

/**
 * vCard 2.1 quoted-printable values use "=" at the end of a line as a soft break.
 * Join those continuation lines back onto the property line.
 */
function joinQuotedPrintableLines(lines: string[]): string[] {
  const out: string[] = [];
  let continuing = false;
  for (const line of lines) {
    if (continuing && out.length > 0) {
      out[out.length - 1] += line;
    } else {
      out.push(line);
    }
    const current = out[out.length - 1];
    const isQp = /quoted-printable/i.test(current.slice(0, Math.max(0, current.indexOf(':'))));
    continuing = isQp && current.endsWith('=');
    if (continuing) out[out.length - 1] = current.slice(0, -1);
  }
  return out;
}

/** True if the text looks like a vCard file. */
export function looksLikeVCard(text: string): boolean {
  return /BEGIN:VCARD/i.test(text.slice(0, 2000));
}

export function parseVCards(text: string): VCardParseResult {
  const lines = joinQuotedPrintableLines(unfoldLines(text));
  const cards: Property[][] = [];
  let current: Property[] | null = null;

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, '');
    if (!line.trim()) continue;
    if (/^BEGIN:VCARD$/i.test(line.trim())) {
      current = [];
      continue;
    }
    if (/^END:VCARD$/i.test(line.trim())) {
      if (current) cards.push(current);
      current = null;
      continue;
    }
    if (!current) continue;
    const prop = parseProperty(line);
    if (prop) current.push(prop);
  }
  // Tolerate a missing END:VCARD at end of file.
  if (current && current.length > 0) cards.push(current);

  const contacts: VCardContact[] = [];
  let skippedNoPhone = 0;
  for (const card of cards) {
    const contact = buildContact(card);
    if (!contact.phone) {
      skippedNoPhone += 1;
      continue;
    }
    contacts.push(contact);
  }

  return { contacts, total: cards.length, skippedNoPhone };
}
