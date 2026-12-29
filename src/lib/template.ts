/** Escape a string for use inside a RegExp source. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Sample full name used when the Template tab has no realistic contact name. */
export const SAMPLE_TEMPLATE_PREVIEW_NAME = 'Maya Lin';

/** Built-in first-name tokens, independent of the user's full-name placeholder word. */
export const FIRST_NAME_PLACEHOLDERS = ['first_name', 'first name', 'firstname'] as const;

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
  const firstNamed = contacts.find((contact) => contact.name.trim());
  if (firstNamed && looksLikeFullName(firstNamed.name)) {
    return firstNamed.name.trim();
  }
  return SAMPLE_TEMPLATE_PREVIEW_NAME;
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
 * True when the template contains a full-name placeholder or a built-in
 * first-name token, so a `<first_name>`-only message still counts as personalized.
 */
export function templateHasPlaceholder(
  template: string,
  placeholder = 'name',
): boolean {
  const fullNameToken = placeholder.trim() || 'name';
  if (templateHasToken(template, fullNameToken)) return true;
  return FIRST_NAME_PLACEHOLDERS.some((token) => templateHasToken(template, token));
}

/**
 * Fill a message template with a person's name.
 * Replaces first-name tokens (`<first_name>`, `<first name>`, `<firstname>`,
 * and the `{{...}}` forms) with the extracted first name, then replaces both
 * `<placeholder>` and `{{placeholder}}` with the full name. Matching is
 * case-insensitive and allows optional whitespace inside the delimiters.
 */
export function personalize(
  template: string,
  name: string,
  placeholder = 'name',
): string {
  const firstName = extractFirstName(name);
  let result = template;
  for (const token of FIRST_NAME_PLACEHOLDERS) {
    result = replaceTokens(result, token, firstName);
  }
  const fullNameToken = placeholder.trim() || 'name';
  return replaceTokens(result, fullNameToken, name);
}
