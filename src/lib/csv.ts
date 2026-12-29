export interface CsvContact {
  name: string;
  phone: string;
  notes: string;
  nickname: string;
}

export interface CsvTable {
  /** Column labels. Generated ("Column 1"...) when the file has no header row. */
  headers: string[];
  hasHeader: boolean;
  /** Data rows, padded to headers.length. */
  rows: string[][];
  delimiter: string;
}

export type NameMode = 'single' | 'split';

export interface ColumnMapping {
  nameMode: NameMode;
  /** Used when nameMode === 'single'. */
  nameColumn: number | null;
  /** Used when nameMode === 'split'. */
  firstNameColumn: number | null;
  lastNameColumn: number | null;
  phoneColumn: number | null;
  /** null means no notes column. */
  notesColumn: number | null;
  /** null means no nickname column. */
  nicknameColumn: number | null;
}

export interface ImportResult {
  contacts: CsvContact[];
  /** Rows skipped because they had no phone number. */
  skippedNoPhone: number;
  /** Rows skipped because they were completely empty in the mapped columns. */
  skippedEmpty: number;
  ignoredColumns: number;
  usedColumns: number[];
}

function detectDelimiter(text: string): string {
  // Look at the first non-empty line, ignoring quoted sections.
  const line = text.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  for (const char of line) {
    if (char === '"') inQuotes = !inQuotes;
    else if (!inQuotes && char in counts) counts[char] += 1;
  }
  let best = ',';
  for (const candidate of [';', '\t']) {
    if (counts[candidate] > counts[best]) best = candidate;
  }
  return best;
}

export function parseCsvRows(text: string, delimiter = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const pushRow = () => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = '';
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      pushRow();
    } else if (char === '\r') {
      // Ignore CR so CRLF is treated as a single newline.
    } else {
      cell += char;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    pushRow();
  }

  return rows.filter((r) => r.some((value) => value.trim() !== ''));
}

/** Normalize a header for matching: lowercase, strip punctuation like #, _, -, (). */
export function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/[#_.:()\-/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** True if a cell value looks like a phone number. */
export function looksLikePhone(value: string): boolean {
  const text = value.trim();
  if (!text) return false;
  // Reject values with letters other than a trailing extension marker.
  const withoutExt = text.replace(/\s*(ext\.?|x)\s*\d+$/i, '');
  if (/[a-z]/i.test(withoutExt)) return false;
  // Reject ISO-style dates like 2026-01-15.
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(text)) return false;
  if (!/^[+\d\s().\-/]+$/.test(withoutExt)) return false;
  const digits = withoutExt.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

const FULL_NAME_HEADERS = [
  /^name$/,
  /^full name$/,
  /^fullname$/,
  /^contact name$/,
  /^contact$/,
  /^display name$/,
  /^person$/,
  /^person name$/,
  /^recipient$/,
  /^recipient name$/,
  /^guest name$/,
  /^guest$/,
  /^member name$/,
  /^member$/,
  /^student name$/,
  /^client name$/,
  /^customer name$/,
  /^preferred name$/,
];

const FIRST_NAME_HEADERS = [
  /^first name$/,
  /^firstname$/,
  /^first$/,
  /^given name$/,
  /^fname$/,
  /^preferred first name$/,
];

const LAST_NAME_HEADERS = [
  /^last name$/,
  /^lastname$/,
  /^last$/,
  /^surname$/,
  /^family name$/,
  /^lname$/,
];

const NOTES_HEADERS = [/^notes?$/, /^comments?$/, /^memo$/, /^remarks?$/];

const NICKNAME_HEADERS = [
  /^nickname$/,
  /^nick name$/,
  /^nick$/,
  /^preferred name$/,
  /^preferred$/,
  /^goes by$/,
  /^short name$/,
  /^alias$/,
];

/** Higher score = better phone column. 0 = not a phone header. */
export function phoneHeaderScore(header: string): number {
  const h = normalizeHeader(header);
  if (!h) return 0;
  // Columns that describe a phone but aren't the number itself.
  if (/\b(type|carrier|opt|consent|verified|status|country code)\b/.test(h)) return 0;
  if (/\b(mobile|cell|cellphone|sms|text)\b/.test(h)) return 5;
  if (/\b(phone|telephone|tel|whatsapp)\b/.test(h)) return 4;
  if (/^(number|phone number|contact number)$/.test(h)) return 3;
  return 0;
}

function findHeader(headers: string[], patterns: RegExp[]): number | null {
  const index = headers.findIndex((header) => patterns.some((pattern) => pattern.test(header)));
  return index === -1 ? null : index;
}

function headerLooksKnown(header: string): boolean {
  const h = normalizeHeader(header);
  return (
    FULL_NAME_HEADERS.some((p) => p.test(h)) ||
    FIRST_NAME_HEADERS.some((p) => p.test(h)) ||
    LAST_NAME_HEADERS.some((p) => p.test(h)) ||
    NOTES_HEADERS.some((p) => p.test(h)) ||
    NICKNAME_HEADERS.some((p) => p.test(h)) ||
    phoneHeaderScore(h) > 0
  );
}

/**
 * Parse CSV text into a table. The first row is treated as a header unless it
 * clearly contains data (e.g. a phone-looking value) and no known header names.
 */
export function parseCsvTable(text: string): CsvTable {
  const raw = text.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(raw);
  const all = parseCsvRows(raw, delimiter);
  if (all.length === 0) {
    return { headers: [], hasHeader: false, rows: [], delimiter };
  }

  const width = Math.max(...all.map((row) => row.length));
  const pad = (row: string[]) =>
    Array.from({ length: width }, (_, i) => (row[i] ?? '').trim());

  const first = pad(all[0]);
  const firstHasPhone = first.some((cell) => looksLikePhone(cell));
  const firstHasKnownHeader = first.some((cell) => headerLooksKnown(cell));
  const firstAllText = first.every((cell) => cell === '' || !/\d/.test(cell));
  const hasHeader =
    all.length > 1 ? firstHasKnownHeader || (!firstHasPhone && firstAllText) : !firstHasPhone;

  const headers = hasHeader
    ? first.map((cell, i) => cell || `Column ${i + 1}`)
    : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
  const rows = (hasHeader ? all.slice(1) : all).map(pad);

  return { headers, hasHeader, rows, delimiter };
}

function phoneLikeRatio(rows: string[][], column: number): number {
  let nonEmpty = 0;
  let phoneLike = 0;
  for (const row of rows) {
    const value = (row[column] ?? '').trim();
    if (!value) continue;
    nonEmpty += 1;
    if (looksLikePhone(value)) phoneLike += 1;
  }
  return nonEmpty === 0 ? 0 : phoneLike / nonEmpty;
}

function nameLikeRatio(rows: string[][], column: number): number {
  let nonEmpty = 0;
  let nameLike = 0;
  for (const row of rows) {
    const value = (row[column] ?? '').trim();
    if (!value) continue;
    nonEmpty += 1;
    if (/[a-z\u00c0-\u024f]/i.test(value) && !looksLikePhone(value) && value.length <= 80) {
      nameLike += 1;
    }
  }
  return nonEmpty === 0 ? 0 : nameLike / nonEmpty;
}

/** Guess the best mapping of columns to name, phone, notes, and nickname. */
export function detectMapping(table: CsvTable): ColumnMapping {
  const normalized = table.headers.map(normalizeHeader);
  const columnCount = table.headers.length;

  // Phone: best header score, tie-broken by how phone-like the values are.
  let phoneColumn: number | null = null;
  let bestScore = 0;
  let bestRatio = -1;
  for (let i = 0; i < columnCount; i++) {
    const score = table.hasHeader ? phoneHeaderScore(table.headers[i]) : 0;
    if (score === 0) continue;
    const ratio = phoneLikeRatio(table.rows, i);
    if (score > bestScore || (score === bestScore && ratio > bestRatio)) {
      phoneColumn = i;
      bestScore = score;
      bestRatio = ratio;
    }
  }
  // If the header-matched column is mostly empty/non-phone, still check sniffing.
  if (phoneColumn !== null && bestRatio < 0.3) {
    // keep header match only if nothing better is found by sniffing below
  }
  if (phoneColumn === null || bestRatio < 0.3) {
    let sniffBest = -1;
    let sniffColumn: number | null = null;
    for (let i = 0; i < columnCount; i++) {
      const ratio = phoneLikeRatio(table.rows, i);
      if (ratio >= 0.6 && ratio > sniffBest) {
        sniffBest = ratio;
        sniffColumn = i;
      }
    }
    if (sniffColumn !== null) phoneColumn = sniffColumn;
  }

  // Name
  const fullName = table.hasHeader ? findHeader(normalized, FULL_NAME_HEADERS) : null;
  const firstName = table.hasHeader ? findHeader(normalized, FIRST_NAME_HEADERS) : null;
  const lastName = table.hasHeader ? findHeader(normalized, LAST_NAME_HEADERS) : null;

  let mapping: ColumnMapping = {
    nameMode: 'single',
    nameColumn: null,
    firstNameColumn: firstName,
    lastNameColumn: lastName,
    phoneColumn,
    notesColumn: table.hasHeader ? findHeader(normalized, NOTES_HEADERS) : null,
    nicknameColumn: table.hasHeader ? findHeader(normalized, NICKNAME_HEADERS) : null,
  };

  const columnHasValues = (column: number | null) =>
    column !== null && table.rows.some((row) => (row[column] ?? '').trim() !== '');

  if (fullName !== null && (columnHasValues(fullName) || firstName === null)) {
    mapping = { ...mapping, nameMode: 'single', nameColumn: fullName };
  } else if (firstName !== null || lastName !== null) {
    mapping = { ...mapping, nameMode: 'split' };
  } else if (fullName !== null) {
    mapping = { ...mapping, nameMode: 'single', nameColumn: fullName };
  } else {
    // Sniff: first column (not the phone) whose values look like names.
    for (let i = 0; i < columnCount; i++) {
      if (i === phoneColumn || i === mapping.nicknameColumn) continue;
      if (nameLikeRatio(table.rows, i) >= 0.6) {
        mapping = { ...mapping, nameMode: 'single', nameColumn: i };
        break;
      }
    }
  }

  if (mapping.notesColumn === phoneColumn || mapping.notesColumn === mapping.nameColumn) {
    mapping.notesColumn = null;
  }
  if (
    mapping.nicknameColumn === phoneColumn ||
    mapping.nicknameColumn === mapping.nameColumn ||
    mapping.nicknameColumn === mapping.firstNameColumn ||
    mapping.nicknameColumn === mapping.lastNameColumn ||
    mapping.nicknameColumn === mapping.notesColumn
  ) {
    mapping.nicknameColumn = null;
  }
  return mapping;
}

export function usedColumns(mapping: ColumnMapping): number[] {
  const used = new Set<number>();
  if (mapping.nameMode === 'single') {
    if (mapping.nameColumn !== null) used.add(mapping.nameColumn);
  } else {
    if (mapping.firstNameColumn !== null) used.add(mapping.firstNameColumn);
    if (mapping.lastNameColumn !== null) used.add(mapping.lastNameColumn);
  }
  if (mapping.phoneColumn !== null) used.add(mapping.phoneColumn);
  if (mapping.notesColumn !== null) used.add(mapping.notesColumn);
  if (mapping.nicknameColumn !== null) used.add(mapping.nicknameColumn);
  return [...used].sort((a, b) => a - b);
}

function cell(row: string[], column: number | null): string {
  if (column === null) return '';
  return (row[column] ?? '').trim();
}

export function rowName(row: string[], mapping: ColumnMapping): string {
  if (mapping.nameMode === 'single') return cell(row, mapping.nameColumn);
  return [cell(row, mapping.firstNameColumn), cell(row, mapping.lastNameColumn)]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Apply a mapping. Rows without a phone number are skipped. */
export function applyMapping(table: CsvTable, mapping: ColumnMapping): ImportResult {
  const contacts: CsvContact[] = [];
  let skippedNoPhone = 0;
  let skippedEmpty = 0;

  for (const row of table.rows) {
    const name = rowName(row, mapping);
    const phone = cell(row, mapping.phoneColumn);
    const notes = cell(row, mapping.notesColumn);
    const nickname = cell(row, mapping.nicknameColumn);
    if (!phone) {
      if (!name && !notes && !nickname) skippedEmpty += 1;
      else skippedNoPhone += 1;
      continue;
    }
    contacts.push({ name, phone, notes, nickname });
  }

  const used = usedColumns(mapping);
  return {
    contacts,
    skippedNoPhone,
    skippedEmpty,
    ignoredColumns: Math.max(0, table.headers.length - used.length),
    usedColumns: used,
  };
}

/** Turn "Spring Gala - Grid view.csv" into "Spring Gala - Grid view". */
export function listNameFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '').trim();
  return base || 'Imported list';
}

/**
 * Convenience: parse and auto-map in one step (used by tests and as a fallback).
 */
export function parseContactsCsv(text: string): CsvContact[] {
  const table = parseCsvTable(text);
  return applyMapping(table, detectMapping(table)).contacts;
}

function escapeCsv(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function contactsToCsv(
  contacts: { name: string; phone: string; notes: string; nickname?: string }[],
): string {
  const header = 'name,phone,notes,nickname';
  const rows = contacts.map((contact) =>
    [contact.name, contact.phone, contact.notes, contact.nickname ?? ''].map(escapeCsv).join(','),
  );
  return [header, ...rows].join('\n');
}
