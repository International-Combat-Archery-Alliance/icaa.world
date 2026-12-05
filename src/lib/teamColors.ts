/**
 * Smooth gradient for larger team badges. Tiny public accents use initials
 * badges instead, so this is only used where the gradient has room to read.
 */
export function teamColorGradient(
  colors: string[] | undefined | null,
  fallback = '#64748B',
): string {
  const values = (colors ?? []).map((color) => color.trim()).filter(Boolean);
  if (values.length === 0) return fallback;
  if (values.length === 1) return values[0];
  return `linear-gradient(135deg, ${values.join(', ')})`;
}

/**
 * Short, stable initials for a team badge.
 *
 * - Acronym-like first words ("MTL Originals") keep the acronym.
 * - Multi-word names use the first letters of the first two words.
 * - Single-word names use the first two letters.
 */
export function teamInitials(name: string): string {
  const words = name
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (words.length === 0) return '?';

  const first = words[0];
  if (/^[A-Z0-9]{2,4}$/.test(first)) {
    return first;
  }
  if (words.length === 1) {
    return first.slice(0, 2).toUpperCase();
  }
  return `${first[0]}${words[1][0]}`.toUpperCase();
}
