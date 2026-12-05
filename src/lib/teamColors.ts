export function teamColorBackground(
  colors: string[] | undefined | null,
  fallback = '#CBD5E1',
): string {
  const values = (colors ?? []).map((color) => color.trim()).filter(Boolean);
  if (values.length === 0) return fallback;
  if (values.length === 1) return values[0];
  return `linear-gradient(135deg, ${values.join(', ')})`;
}

/**
 * Hard-edged color segments for tiny public accents. A smooth gradient at
 * swatch size blends into mud; distinct bands stay readable.
 */
export function teamColorSegments(
  colors: string[] | undefined | null,
  fallback = '#CBD5E1',
): string {
  const values = (colors ?? []).map((color) => color.trim()).filter(Boolean);
  if (values.length === 0) return fallback;
  if (values.length === 1) return values[0];

  const size = 100 / values.length;
  const stops = values
    .map((color, index) => {
      const start = index * size;
      const end = (index + 1) * size;
      return `${color} ${start}% ${end}%`;
    })
    .join(', ');
  return `linear-gradient(90deg, ${stops})`;
}
