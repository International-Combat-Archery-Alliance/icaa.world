export function teamColorBackground(
  colors: string[] | undefined | null,
  fallback = '#CBD5E1',
): string {
  const values = (colors ?? []).map((color) => color.trim()).filter(Boolean);
  if (values.length === 0) return fallback;
  if (values.length === 1) return values[0];
  return `linear-gradient(135deg, ${values.join(', ')})`;
}
