/** Escape a string for use inside a RegExp source. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Fill a message template with a person's name.
 * Replaces both `<placeholder>` and `{{placeholder}}`, case-insensitively,
 * and allows optional whitespace inside the delimiters.
 */
export function personalize(
  template: string,
  name: string,
  placeholder = 'name',
): string {
  const token = escapeRegExp(placeholder.trim() || 'name');
  const patterns = [
    new RegExp(`<\\s*${token}\\s*>`, 'gi'),
    new RegExp(`\\{\\{\\s*${token}\\s*\\}\\}`, 'gi'),
  ];
  let result = template;
  for (const pattern of patterns) {
    result = result.replace(pattern, name);
  }
  return result;
}
