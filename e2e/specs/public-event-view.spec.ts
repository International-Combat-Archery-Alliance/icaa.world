import { test, expect } from '../support/event-fixtures';

/**
 * Public event detail page rendered from an API-seeded, fully finalized event.
 *
 * The whole competition lifecycle is driven over HTTP (`seedFinalizedEvent`)
 * and only the public page is exercised in the browser. Requires
 * `VITE_ENABLE_NEW_EVENT_UI=true`, which `.env.e2e` sets for the preview build.
 */
test.describe('public event page @events @playoffs', () => {
  test('renders schedule, final standings, bracket, champion, and placements', async ({
    eventApi,
    page,
  }) => {
    const fixture = await eventApi.seedFinalizedEvent(4);

    expect(fixture.event.status).toBe('FINALIZED');
    expect(fixture.bracket.placement.map((row) => row.placement)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(fixture.runnerUpName).not.toBe('');

    await page.goto(`/events/${fixture.event.id}/event-details`);

    // Details card.
    await expect(page.getByText(`Event: ${fixture.eventName}`)).toBeVisible();

    const card = (title: string) =>
      page.locator('[data-slot="card"]').filter({
        has: page.getByText(title, { exact: true }),
      });

    // Qualifying schedule with recorded scores. With playoffs present the
    // schedule card is titled "Qualifying Schedule" and only shows qualifying
    // games (the bracket card owns playoff games).
    const scheduleCard = card('Qualifying Schedule');
    await expect(scheduleCard).toBeVisible();
    await expect(scheduleCard.getByText('7 – 5').first()).toBeVisible();

    // Finalized standings are served from the frozen record, so the card is
    // titled "Final Standings" (not "Qualifying Standings") and ranks by
    // official placement.
    const standingsCard = card('Final Standings');
    await expect(standingsCard).toBeVisible();
    for (const team of fixture.teams) {
      await expect(
        standingsCard.getByText(team.name, { exact: true }).first(),
      ).toBeVisible();
    }

    // Official bracket card: champion banner + "Final placement" list.
    const bracketCard = card('Playoffs');
    await expect(bracketCard).toBeVisible();
    await expect(
      bracketCard.getByText('Champion', { exact: true }),
    ).toBeVisible();
    await expect(
      bracketCard.getByText(fixture.championName, { exact: true }).first(),
    ).toBeVisible();
    await expect(
      bracketCard.getByText('Final placement', { exact: true }),
    ).toBeVisible();

    for (const row of fixture.placements) {
      const name = row.teamName ?? '';
      await expect(
        bracketCard.getByText(`${row.placement}. ${name}`, { exact: true }),
      ).toBeVisible();
    }
    expect(fixture.placements[0]?.teamName).toBe(fixture.championName);
    expect(fixture.placements[1]?.teamName).toBe(fixture.runnerUpName);
  });
});
