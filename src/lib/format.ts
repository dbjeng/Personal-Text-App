/** Display name with an optional nickname, e.g. `Sarah Chen · "Sare"`. */
export function formatContactLabel(name: string, nickname?: string): string {
  const base = name.trim() || 'Untitled';
  const nick = nickname?.trim();
  return nick ? `${base} · "${nick}"` : base;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const first = parts[0][0] ?? '';
  const last = parts[parts.length - 1][0] ?? '';
  return (first + last).toUpperCase();
}

const AVATAR_HUES = [160, 18, 200, 32, 280, 145, 350, 220];

/** Compact one-line preview of a personalized message. */
export function messageSnippet(text: string, max = 88): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= max) return compact;
  return `${compact.slice(0, Math.max(1, max - 1))}…`;
}

export function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const hue = AVATAR_HUES[hash % AVATAR_HUES.length];
  return `hsl(${hue} 28% 36%)`;
}
