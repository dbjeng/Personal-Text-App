/** Escape a string for use inside a RegExp source. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Sample full name used when the Template tab has no realistic contact name. */
export const SAMPLE_TEMPLATE_PREVIEW_NAME = 'Maya Lin';

/** Built-in first-name tokens, independent of the user's full-name placeholder word. */
export const FIRST_NAME_PLACEHOLDERS = ['first_name', 'first name', 'firstname'] as const;

/** Built-in nickname tokens. Empty nicknames fall back to the extracted first name. */
export const NICKNAME_PLACEHOLDERS = ['nickname'] as const;

/**
 * Pull a greeting first name out of a stored contact name.
 * Empty / whitespace-only names return `""`.
 * `"Last, First"` (and `"Last, First Middle"`) use the first token after the comma.
 * Otherwise the first whitespace-delimited token is used.
 */
export function extractFirstName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';

  const comma = trimmed.indexOf(',');
  if (comma !== -1) {
    const afterComma = trimmed.slice(comma + 1).trim();
    if (afterComma) {
      return afterComma.split(/\s+/)[0] ?? '';
    }
  }

  return trimmed.split(/\s+/)[0] ?? '';
}

/** True when a name has a last name as well as a first name. */
export function looksLikeFullName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const comma = trimmed.indexOf(',');
  if (comma !== -1) {
    const before = trimmed.slice(0, comma).trim();
    const after = trimmed.slice(comma + 1).trim();
    return Boolean(before && after);
  }
  return /\s/.test(trimmed);
}

/**
 * Pick a Template-tab preview name: the first contact in the active list when
 * that name is a full name, otherwise a sample full name so `<first_name>` and
 * `<name>` render differently.
 */
export function templatePreviewName(contacts: { name: string }[]): string {
  return templatePreviewContact(contacts).name;
}

/** Preview person for the Template tab, including nickname when the list has one. */
export function templatePreviewContact(
  contacts: { name: string; nickname?: string }[],
): { name: string; nickname: string } {
  const firstNamed = contacts.find((contact) => contact.name.trim());
  if (firstNamed && looksLikeFullName(firstNamed.name)) {
    return {
      name: firstNamed.name.trim(),
      nickname: firstNamed.nickname?.trim() ?? '',
    };
  }
  return { name: SAMPLE_TEMPLATE_PREVIEW_NAME, nickname: '' };
}

/** Nickname if present, otherwise the extracted first name. */
export function nicknameOrFirstName(name: string, nickname?: string): string {
  const nick = nickname?.trim() ?? '';
  return nick || extractFirstName(name);
}

/** Nickname if present, otherwise the stored full name. */
export function nicknameOrFullName(name: string, nickname?: string): string {
  const nick = nickname?.trim() ?? '';
  return nick || name;
}

function tokenSource(token: string): string {
  return escapeRegExp(token.trim()).replace(/ /g, '\\s+');
}

function tokenPatterns(token: string, flags: string): RegExp[] {
  const source = tokenSource(token);
  return [
    new RegExp(`<\\s*${source}\\s*>`, flags),
    new RegExp(`\\{\\{\\s*${source}\\s*\\}\\}`, flags),
  ];
}

function replaceTokens(template: string, token: string, value: string): string {
  let result = template;
  for (const pattern of tokenPatterns(token, 'gi')) {
    result = result.replace(pattern, value);
  }
  return result;
}

function templateHasToken(template: string, token: string): boolean {
  return tokenPatterns(token, 'i').some((pattern) => pattern.test(template));
}

/**
 * True when the template contains a full-name placeholder, a built-in
 * first-name token, or a nickname token, so a `<nickname>`-only message still
 * counts as personalized.
 */
export function templateHasPlaceholder(
  template: string,
  placeholder = 'name',
): boolean {
  const fullNameToken = placeholder.trim() || 'name';
  if (templateHasToken(template, fullNameToken)) return true;
  if (FIRST_NAME_PLACEHOLDERS.some((token) => templateHasToken(template, token))) return true;
  return NICKNAME_PLACEHOLDERS.some((token) => templateHasToken(template, token));
}

/**
 * Fill a message template with a person's name.
 * When a nickname is present, full-name placeholders (`<name>` / custom word),
 * first-name tokens, and `<nickname>` aliases all use that trimmed nickname.
 * Otherwise full-name placeholders use the stored name, and first-name /
 * nickname tokens use `extractFirstName(name)`. Matching is case-insensitive
 * and allows optional whitespace inside the delimiters.
 */
export function personalize(
  template: string,
  name: string,
  placeholder = 'name',
  nickname = '',
): string {
  const greeting = nicknameOrFirstName(name, nickname);
  const displayName = nicknameOrFullName(name, nickname);
  let result = template;
  for (const token of NICKNAME_PLACEHOLDERS) {
    result = replaceTokens(result, token, greeting);
  }
  for (const token of FIRST_NAME_PLACEHOLDERS) {
    result = replaceTokens(result, token, greeting);
  }
  const fullNameToken = placeholder.trim() || 'name';
  return replaceTokens(result, fullNameToken, displayName);
}
