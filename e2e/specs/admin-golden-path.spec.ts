import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../support/fixtures';

/**
 * Full admin lifecycle through the real UI:
 * create event -> create teams -> add teams -> qualifying -> qualifying
 * results -> playoff field size -> bracket -> playoff results -> finalize ->
 * public page.
 *
 * Determinism: the four teams are seeded with deliberately distinct round-robin
 * records (Alpha 3-0, Bravo 2-1, Charlie 1-2, Delta 0-3). That makes the
 * qualifying ranks 1-4 exact and independent of tiebreakers. Every game, in
 * qualifying and in the bracket, is then won by the stronger label, so the
 * bracket seeds are 1 Alpha, 2 Bravo, 3 Charlie, 4 Delta and the expected
 * outcome is fixed: semifinals 1v4 and 2v3, Alpha beats Bravo in the final,
 * Bravo beats Charlie in the third-place game. Champion Alpha, placements
 * 1 Alpha, 2 Bravo, 3 Charlie, 4 Delta.
 */

const TEAM_LABELS = ['Alpha', 'Bravo', 'Charlie', 'Delta'] as const;
type TeamLabel = (typeof TEAM_LABELS)[number];

const QUALIFYING_WINNER_SCORE = 7;
const QUALIFYING_LOSER_SCORE = 5;
const PLAYOFF_WINNER_SCORE = 7;
const PLAYOFF_LOSER_SCORE = 3;

interface ScoreRowSnapshot {
  gameNo: string;
  home: string;
  away: string;
}

/** Yesterday/two days ago as YYYY-MM-DD in UTC (the form's timezone). */
function utcDateOffset(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function teamName(runId: string, label: TeamLabel): string {
  return `E2E ${runId} ${label}`;
}

/** Lower is stronger. Derived from the visible team name suffix. */
function teamStrength(name: string): number {
  const index = TEAM_LABELS.findIndex((label) => name.endsWith(` ${label}`));
  return index === -1 ? Number.POSITIVE_INFINITY : index;
}

function isTbd(name: string): boolean {
  return name === '' || name === 'TBD';
}

/**
 * shadcn `FormLabel` points at a control id that Radix Select does not render,
 * so `Timezone` / `Currency` cannot be reached with getByLabel. Scope to the
 * form item that owns the visible label instead.
 */
function formItem(page: Page, label: string): Locator {
  return page.locator('[data-slot="form-item"]').filter({ hasText: label });
}

async function readTableRows(
  page: Page,
  phase: string,
  status: string,
): Promise<ScoreRowSnapshot[]> {
  return page
    .locator(`tr[data-phase="${phase}"][data-status="${status}"]`)
    .evaluateAll((rows) =>
      rows.map((row) => {
        const cells = row.querySelectorAll('td');
        return {
          gameNo: row.getAttribute('data-game-no') ?? '',
          home: cells[1]?.textContent?.trim() ?? '',
          away: cells[2]?.textContent?.trim() ?? '',
        };
      }),
    );
}

test.describe('@events @playoffs', () => {
  test('admin golden path: event lifecycle through finalize and the public page', async ({
    adminPage,
    runId,
  }) => {
    test.setTimeout(180_000);

    const page = adminPage;
    const eventName = `E2E ${runId} Cup`;
    const eventDate = utcDateOffset(-1);
    const registrationCloseDate = utcDateOffset(-2);
    const championName = teamName(runId, 'Alpha');

    // Suppress the analytics consent banner: it is fixed to the viewport
    // bottom and can cover the form's submit button.
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'icaa_analytics_consent',
        JSON.stringify('denied'),
      );
    });

    async function fillField(label: string, value: string): Promise<void> {
      await page.getByLabel(label, { exact: true }).fill(value);
    }

    async function selectFormOption(
      label: string,
      option: string | RegExp,
    ): Promise<void> {
      await formItem(page, label).getByRole('combobox').click();
      await page.getByRole('option', { name: option }).click();
    }

    async function saveScore(
      gameNo: string,
      homeScore: number,
      awayScore: number,
    ): Promise<void> {
      await page
        .getByLabel(`Home score for game ${gameNo}`, { exact: true })
        .fill(String(homeScore));
      await page
        .getByLabel(`Away score for game ${gameNo}`, { exact: true })
        .fill(String(awayScore));

      const [response] = await Promise.all([
        page.waitForResponse(
          (candidate) =>
            candidate.request().method() === 'PUT' &&
            candidate.url().includes(`/games/${gameNo}/result`),
        ),
        page
          .locator(`tr[data-game-no="${gameNo}"]`)
          .getByRole('button', { name: 'Save', exact: true })
          .click(),
      ]);
      expect(response.status()).toBe(200);
      await expect(
        page.locator(`tr[data-game-no="${gameNo}"][data-status="COMPLETED"]`),
      ).toBeVisible();
    }

    async function revealTeamInList(name: string): Promise<void> {
      const nameText = page.getByText(name, { exact: true }).first();
      const loadMore = page.getByRole('button', {
        name: 'Load more teams',
      });
      const loadingMore = page.getByRole('button', { name: 'Loading…' });
      for (let attempt = 0; attempt < 20; attempt++) {
        if (await nameText.isVisible().catch(() => false)) return;
        if ((await loadMore.count()) === 0) break;
        // The button is replaced by "Loading…" while the next page arrives.
        // A bounded click + poll keeps a refetch race from hanging the test.
        await loadMore.click({ timeout: 5_000 }).catch(() => undefined);
        await expect
          .poll(
            async () =>
              (await nameText.isVisible().catch(() => false)) ||
              ((await loadMore.count()) === 0 &&
                (await loadingMore.count()) === 0),
            { timeout: 10_000 },
          )
          .toBe(true)
          .catch(() => undefined);
      }
      await expect(nameText).toBeVisible();
    }

    let eventId = '';
    let firstQualifyingGameNo = '';

    await test.step('session bootstrap: home page shows the Admin nav link', async () => {
      await page.goto('/');
      await expect(
        page.getByRole('link', { name: 'Admin', exact: true }),
      ).toBeVisible();
    });

    await test.step('create the event through the admin form', async () => {
      await page.goto('/admin#create-event');
      await expect(
        page.getByRole('button', { name: 'Submit', exact: true }),
      ).toBeVisible();

      await fillField('Event Name', eventName);
      await fillField('Event Date', eventDate);

      await fillField('Registration Close Date', registrationCloseDate);
      await fillField('Registration Close Time', '00:00');

      await fillField('Event Start Time', '00:00');
      await fillField('Event End Time', '23:59');
      // The form builds its options from Intl.supportedValuesOf('timeZone'),
      // which in Chromium does not include "UTC" (nor Etc/*). Africa/Abidjan
      // is a fixed UTC+0 zone, so the event still runs in UTC.
      await selectFormOption('Timezone', /^Africa\/Abidjan\b/);

      await fillField('Location Name (Venue)', `E2E ${runId} Arena`);
      await fillField('Street Address', '1 Test Way');
      await fillField('City', 'Testville');
      await fillField('State/Prov', 'TS');
      await fillField('Country', 'USA');
      await fillField('Zip Code', '12345');

      await fillField('Team Price', '50');
      await selectFormOption('Currency', 'USD');
      await fillField('Min Team Size', '2');
      await fillField('Max Team Size', '8');

      const [createResponse] = await Promise.all([
        page.waitForResponse(
          (candidate) =>
            candidate.request().method() === 'POST' &&
            candidate.url().endsWith('/events/v1'),
        ),
        page.getByRole('button', { name: 'Submit', exact: true }).click(),
      ]);
      expect(createResponse.status()).toBe(200);
      const created = (await createResponse.json()) as { id: string };
      eventId = created.id;
      expect(eventId).not.toBe('');

      const successDialog = page.getByRole('alertdialog');
      await expect(
        successDialog.getByRole('heading', {
          name: 'Event Creation Successful!',
        }),
      ).toBeVisible();
      await successDialog.getByRole('button', { name: 'OK' }).click();
      await expect(successDialog).toBeHidden();
    });

    await test.step('create four teams on the Teams tab', async () => {
      await page.goto('/admin#teams');
      await expect(
        page.getByRole('button', { name: 'Create team', exact: true }),
      ).toBeVisible();

      for (const label of TEAM_LABELS) {
        const name = teamName(runId, label);
        await fillField('Team name', name);
        await fillField('Home city', `E2E City ${label}`);

        const [createResponse] = await Promise.all([
          page.waitForResponse(
            (candidate) =>
              candidate.request().method() === 'POST' &&
              candidate.url().endsWith('/events/v1/teams'),
          ),
          page
            .getByRole('button', { name: 'Create team', exact: true })
            .click(),
        ]);
        expect(createResponse.status()).toBe(200);
        await expect(
          page.getByText('Team created.', { exact: true }),
        ).toBeVisible();
      }

      // The all-teams list is name-sorted and paginated, and a local DynamoDB
      // accumulates teams between runs. Reload once so the assertions below
      // are not racing the create invalidations, then page through it.
      await page.reload();
      await expect(
        page.getByRole('button', { name: 'Create team', exact: true }),
      ).toBeVisible();
      for (const label of TEAM_LABELS) {
        await revealTeamInList(teamName(runId, label));
      }
    });

    await test.step('add all four teams to the event', async () => {
      await page.goto(`/admin?event=${eventId}#event-teams`);

      const addTeamSelect = page
        .locator('[data-slot="select-trigger"]')
        .filter({ hasText: 'Select a team to add' });
      const addTeamButton = page.getByRole('button', {
        name: 'Add team',
        exact: true,
      });
      const eventTeamsTable = page.locator('table');

      for (const [index, label] of TEAM_LABELS.entries()) {
        const name = teamName(runId, label);
        await addTeamSelect.click();
        await page.getByRole('option', { name }).click();

        const [seedResponse] = await Promise.all([
          page.waitForResponse(
            (candidate) =>
              candidate.request().method() === 'POST' &&
              candidate.url().includes(`/events/v1/${eventId}/teams/`) &&
              candidate.url().endsWith('/seed'),
          ),
          addTeamButton.click(),
        ]);
        expect(seedResponse.status()).toBe(200);
        await expect(
          page.getByText('Team added to the event.', { exact: true }),
        ).toBeVisible();
        await expect(eventTeamsTable.locator('tbody tr')).toHaveCount(
          index + 1,
        );
        await expect(
          eventTeamsTable.getByText(name, { exact: true }),
        ).toBeVisible();
      }
    });

    await test.step('start qualifying and generate the round robin', async () => {
      await page.goto(`/admin?event=${eventId}#schedule`);
      await expect(
        page.getByText('Generate schedule', { exact: true }),
      ).toBeVisible();

      await page
        .getByRole('button', { name: 'Start qualifying', exact: true })
        .click();
      await expect(page.getByText('Qualifying', { exact: true })).toBeVisible();

      const generateButton = page.getByRole('button', {
        name: 'Generate',
        exact: true,
      });
      await expect(generateButton).toBeEnabled();

      const [generateResponse] = await Promise.all([
        page.waitForResponse(
          (candidate) =>
            candidate.request().method() === 'POST' &&
            candidate.url().endsWith(`/events/v1/${eventId}/games/generate`),
        ),
        generateButton.click(),
      ]);
      expect(generateResponse.status()).toBe(200);
      await expect(
        page.getByText('Generated 6 games.', { exact: true }),
      ).toBeVisible();
      await expect(page.locator('tr[data-phase="QUALIFYING"]')).toHaveCount(6);
    });

    await test.step('record qualifying results', async () => {
      const games = await readTableRows(page, 'QUALIFYING', 'SCHEDULED');
      expect(games).toHaveLength(6);
      firstQualifyingGameNo = games[0]?.gameNo ?? '';
      expect(firstQualifyingGameNo).not.toBe('');

      for (const game of games) {
        const homeWins = teamStrength(game.home) < teamStrength(game.away);
        await saveScore(
          game.gameNo,
          homeWins ? QUALIFYING_WINNER_SCORE : QUALIFYING_LOSER_SCORE,
          homeWins ? QUALIFYING_LOSER_SCORE : QUALIFYING_WINNER_SCORE,
        );
      }

      await expect(
        page.locator('tr[data-phase="QUALIFYING"][data-status="COMPLETED"]'),
      ).toHaveCount(6);
    });

    await test.step('set the playoff field size and generate the bracket', async () => {
      await page.getByLabel('Playoff field size', { exact: true }).fill('4');
      await page
        .getByRole('button', { name: 'Save field size', exact: true })
        .click();
      await expect(
        page.getByText('Playoff field size saved: 4 teams.', { exact: true }),
      ).toBeVisible();

      const [generateResponse] = await Promise.all([
        page.waitForResponse(
          (candidate) =>
            candidate.request().method() === 'POST' &&
            candidate.url().endsWith(`/events/v1/${eventId}/playoffs/generate`),
        ),
        page.getByRole('button', { name: 'Generate playoff bracket' }).click(),
      ]);
      expect(generateResponse.status()).toBe(200);
      await expect(
        page.getByText('Generated 4 playoff games.', { exact: true }),
      ).toBeVisible();
      await expect(page.locator('tr[data-phase="PLAYOFF"]')).toHaveCount(4);
    });

    await test.step('record playoff results in passes until the bracket resolves', async () => {
      const completedGameNos: string[] = [];

      for (let pass = 0; pass < 6; pass++) {
        const scheduled = await readTableRows(page, 'PLAYOFF', 'SCHEDULED');
        if (scheduled.length === 0) break;

        const ready = scheduled.filter(
          (game) => !isTbd(game.home) && !isTbd(game.away),
        );
        if (ready.length === 0) {
          // A feeder just resolved; wait for the refetch that fills the
          // dependent final/third-place slots instead of sleeping.
          await expect
            .poll(async () => {
              const current = await readTableRows(page, 'PLAYOFF', 'SCHEDULED');
              return current.some(
                (game) => !isTbd(game.home) && !isTbd(game.away),
              );
            })
            .toBe(true);
          continue;
        }

        for (const game of ready) {
          const homeWins = teamStrength(game.home) < teamStrength(game.away);
          await saveScore(
            game.gameNo,
            homeWins ? PLAYOFF_WINNER_SCORE : PLAYOFF_LOSER_SCORE,
            homeWins ? PLAYOFF_LOSER_SCORE : PLAYOFF_WINNER_SCORE,
          );
          completedGameNos.push(game.gameNo);
        }

        await expect
          .poll(async () => {
            const current = await readTableRows(page, 'PLAYOFF', 'SCHEDULED');
            return (
              current.length === 0 ||
              current.some((game) => !isTbd(game.home) && !isTbd(game.away))
            );
          })
          .toBe(true);
      }

      expect(completedGameNos).toHaveLength(4);
      await expect(
        page.locator('tr[data-phase="PLAYOFF"][data-status="SCHEDULED"]'),
      ).toHaveCount(0);
      await expect(
        page.locator('tr[data-phase="PLAYOFF"][data-status="COMPLETED"]'),
      ).toHaveCount(4);
    });

    await test.step('finalize the event and lock the schedule', async () => {
      const finalizeButton = page.getByRole('button', {
        name: 'Finalize event',
        exact: true,
      });
      await expect(finalizeButton).toBeEnabled();
      await finalizeButton.click();

      const dialog = page.getByRole('alertdialog');
      await expect(
        dialog.getByRole('heading', { name: 'Finalize event?' }),
      ).toBeVisible();

      const [patchResponse] = await Promise.all([
        page.waitForResponse(
          (candidate) =>
            candidate.request().method() === 'PATCH' &&
            candidate.url().endsWith(`/events/v1/${eventId}`),
        ),
        dialog
          .getByRole('button', { name: 'Finalize event', exact: true })
          .click(),
      ]);
      expect(patchResponse.status()).toBe(200);

      await expect(
        page.getByText(
          'Event finalized. Schedule and results are now locked.',
          {
            exact: true,
          },
        ),
      ).toBeVisible();
      await expect(page.getByText('Finalized', { exact: true })).toBeVisible();
      await expect(
        page.getByLabel(`Home score for game ${firstQualifyingGameNo}`, {
          exact: true,
        }),
      ).toBeDisabled();
      await expect(
        page.getByLabel(/^Home score for game \d+$/).first(),
      ).toBeDisabled();
    });

    await test.step('public event page shows the standings, bracket, and placements', async () => {
      await page.goto(`/events/${eventId}/event-details`);
      await expect(page.getByText(eventName).first()).toBeVisible();

      const standingsCard = page
        .locator('[data-slot="card"]')
        .filter({ hasText: 'Final Standings' });
      await expect(standingsCard).toBeVisible();
      for (const label of TEAM_LABELS) {
        await expect(
          standingsCard
            .getByText(teamName(runId, label), { exact: true })
            .first(),
        ).toBeVisible();
      }

      await expect(
        page.getByText('Qualifying Schedule', { exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/^7 – 5$/).first()).toBeVisible();

      const bracketCard = page.locator('[data-slot="card"]').filter({
        hasText:
          'Single-elimination bracket seeded from the qualifying standings.',
      });
      await expect(bracketCard).toBeVisible();
      await expect(
        bracketCard.getByText('Playoffs', { exact: true }),
      ).toBeVisible();
      await expect(
        bracketCard.getByText('Champion', { exact: true }),
      ).toBeVisible();
      await expect(
        bracketCard.getByText(championName, { exact: true }).first(),
      ).toBeVisible();

      await expect(
        bracketCard.getByText('Final placement', { exact: true }),
      ).toBeVisible();
      const placements: Array<[TeamLabel, number]> = [
        ['Alpha', 1],
        ['Bravo', 2],
        ['Charlie', 3],
        ['Delta', 4],
      ];
      for (const [label, placement] of placements) {
        await expect(
          bracketCard.getByText(`${placement}. ${teamName(runId, label)}`, {
            exact: true,
          }),
        ).toBeVisible();
      }

      // The third-place game must be present and resolved, not just the final.
      await expect(
        bracketCard.getByText('3rd Place Game', { exact: true }),
      ).toBeVisible();
    });
  });
});
