export interface CircuitPointsRow {
  placement: number;
  points: number;
}

export const DEFAULT_CIRCUIT_POINTS: readonly CircuitPointsRow[] = [
  { placement: 1, points: 100 },
  { placement: 2, points: 80 },
  { placement: 3, points: 65 },
  { placement: 4, points: 55 },
  { placement: 5, points: 45 },
  { placement: 6, points: 35 },
  { placement: 7, points: 25 },
  { placement: 8, points: 15 },
];

export function circuitPointsToRows(
  points: Record<string, number> | undefined,
): CircuitPointsRow[] {
  if (!points) {
    return [];
  }

  return Object.entries(points)
    .map(([placement, value]) => ({
      placement: Number(placement),
      points: value,
    }))
    .sort((a, b) => a.placement - b.placement);
}

export function circuitPointsRowsToRecord(
  rows: CircuitPointsRow[],
): Record<string, number> {
  const record: Record<string, number> = {};
  for (const row of rows) {
    // Later duplicates win so the submitted table matches the last row shown.
    record[String(row.placement)] = row.points;
  }
  return record;
}
