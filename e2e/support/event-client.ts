import type { APIRequestContext, APIResponse } from '@playwright/test';
import { config } from './config';

/**
 * Typed HTTP client for the event-registration API.
 *
 * Everything here goes through the real running service (routes, OpenAPI
 * validation, auth middleware, DynamoDB Local). Nothing imports Go handlers
 * and nothing is mocked.
 *
 * Contract notes pinned against the INT-65 backend (`spec/api.yaml`):
 * - PATCH `/events/v1/{id}` takes the *writable* Event shape only. `id`,
 *   `version`, `signUpStats`, and `championTeamId` are read-only and are
 *   rejected by the OpenAPI validator, so `patchEvent` always fetches the
 *   current event and strips them before applying the overrides.
 * - Four teams produce 6 round-robin qualifying games (no BYE rows for an
 *   even field) and 4 playoff games (2 semifinals + final + third place).
 * - Playoff generation requires `playoffFieldSize`; without it the API returns
 *   409 `Playoff field size must be set before generating the bracket`.
 */

export type EventStatus = 'SETUP' | 'QUALIFYING' | 'PLAYOFFS' | 'FINALIZED';
export type GamePhase = 'QUALIFYING' | 'PLAYOFF';
export type GameStatus =
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'FORFEIT'
  | 'DOUBLE_FORFEIT'
  | 'CANCELLED'
  | 'BYE';

export interface EventAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface ApiEvent {
  id: string;
  version: number;
  name: string;
  location: { name: string; address: EventAddress };
  timeZone: string;
  startTime: string;
  endTime: string;
  registrationCloseTime: string;
  registrationOptions: {
    registrationType: 'ByIndividual' | 'ByTeam';
    price: { currency: string; amount: number };
  }[];
  allowedTeamSizeRange: { min: number; max: number };
  signUpStats: {
    numTeams: number;
    numRosteredPlayers: number;
    numTotalPlayers: number;
  };
  status?: EventStatus;
  tiebreakers?: string[];
  playoffFieldSize?: number | null;
  rulesDocLink?: string;
  imageName?: string;
  media?: unknown[];
  championTeamId?: string | null;
  /** Circuit this event belongs to; null/omitted means no circuit. */
  circuitId?: string | null;
  /** Placement-to-points table that replaces the circuit default for this event. */
  circuitPointsOverride?: Record<string, number> | null;
}

/** The PATCH body: the Event minus every `readOnly` property. */
export type WritableEvent = Omit<
  ApiEvent,
  'id' | 'version' | 'signUpStats' | 'championTeamId'
>;

export interface ApiTeam {
  id: string;
  version: number;
  name: string;
  homeCity: string;
  status?: 'ACTIVE' | 'ARCHIVED';
  colors?: string[];
}

export interface ApiParticipation {
  eventId: string;
  teamId: string;
  status: 'REGISTERED' | 'CONFIRMED' | 'WITHDRAWN' | 'DNS';
  rosterSnapshot: string[];
  rosterSizeAtEvent: number;
  version: number;
}

export interface ApiGameSide {
  teamId?: string | null;
  teamName?: string | null;
  isBye?: boolean;
  seed?: number | null;
  advancedFromGameId?: string | null;
}

export interface ApiGame {
  eventId: string;
  gameNo: number;
  phase: GamePhase;
  round: number;
  seq: number;
  status: GameStatus;
  sideA: ApiGameSide;
  sideB: ApiGameSide;
  scoreA?: number | null;
  scoreB?: number | null;
  forfeitSide?: 'A' | 'B' | null;
  nextGameId?: string | null;
  nextGameSlot?: 'A' | 'B' | null;
  loserNextGameId?: string | null;
  loserNextGameSlot?: 'A' | 'B' | null;
  prevAId?: string | null;
  prevBId?: string | null;
  prevAOutcome?: 'WINNER' | 'LOSER' | null;
  prevBOutcome?: 'WINNER' | 'LOSER' | null;
  notes?: string | null;
  matchFormat?: unknown;
  startTime?: string | null;
  version: number;
}

export interface ApiStanding {
  teamId: string;
  teamName: string;
  gp: number;
  wins: number;
  draws: number;
  losses: number;
  pf: number;
  pa: number;
  net: number;
  qualifyingRank: number;
  placement?: number;
  dns: boolean;
}

export interface ApiPlacement {
  teamId: string;
  placement: number;
  teamName?: string;
  qualifyingRank?: number;
}

export interface ApiBracket {
  games: ApiGame[];
  championTeamId?: string | null;
  placement: ApiPlacement[];
}

export interface CreateEventOptions {
  name?: string;
  status?: EventStatus;
  playoffFieldSize?: number;
}

export interface QualifyingFixture {
  event: ApiEvent;
  teams: ApiTeam[];
  standings: ApiStanding[];
  games: ApiGame[];
}

export interface FinalizedEventFixture extends QualifyingFixture {
  eventId: string;
  eventName: string;
  /** Playoff games (2 semifinals + final + third place for a 4-team field). */
  playoffGames: ApiGame[];
  bracket: ApiBracket;
  championTeamId: string;
  championName: string;
  runnerUpName: string;
  /** Final placement rows in placement order (1..4). */
  placements: ApiPlacement[];
  finalStandings: ApiStanding[];
}

export interface EventApiClient {
  readonly runId: string;
  createEvent(options?: CreateEventOptions): Promise<ApiEvent>;
  createTeam(name: string, homeCity?: string): Promise<ApiTeam>;
  seedTeam(eventId: string, teamId: string): Promise<ApiParticipation>;
  getEvent(eventId: string): Promise<ApiEvent>;
  patchEventRaw(
    eventId: string,
    overrides: Partial<WritableEvent>,
  ): Promise<APIResponse>;
  patchEvent(
    eventId: string,
    overrides: Partial<WritableEvent>,
  ): Promise<ApiEvent>;
  startQualifying(eventId: string): Promise<ApiEvent>;
  generateSchedule(
    eventId: string,
    body?: Record<string, unknown>,
  ): Promise<ApiGame[]>;
  completeQualifyingGames(
    eventId: string,
    scores?: { scoreA: number; scoreB: number },
  ): Promise<ApiGame[]>;
  putGameResultRaw(
    eventId: string,
    gameNo: number,
    body: Record<string, unknown>,
  ): Promise<APIResponse>;
  putGameResult(
    eventId: string,
    gameNo: number,
    body: Record<string, unknown>,
  ): Promise<ApiGame>;
  completeGame(
    eventId: string,
    gameNo: number,
    scores?: { scoreA: number; scoreB: number },
  ): Promise<ApiGame>;
  setPlayoffFieldSize(eventId: string, fieldSize: number): Promise<ApiEvent>;
  generatePlayoffsRaw(
    eventId: string,
    body?: Record<string, unknown>,
  ): Promise<APIResponse>;
  generatePlayoffs(
    eventId: string,
    body?: Record<string, unknown>,
  ): Promise<ApiGame[]>;
  completePlayoffs(eventId: string): Promise<ApiGame[]>;
  putPlayoffSideRaw(
    eventId: string,
    gameNo: number,
    body: Record<string, unknown>,
  ): Promise<APIResponse>;
  finalizeEvent(eventId: string): Promise<ApiEvent>;
  getBracket(eventId: string): Promise<ApiBracket>;
  getStandings(eventId: string): Promise<ApiStanding[]>;
  getGames(eventId: string): Promise<ApiGame[]>;
  seedQualifyingEvent(teamCount?: number): Promise<QualifyingFixture>;
  seedFinalizedEvent(
    teamCount?: number,
    circuit?: { circuitId: string; pointsOverride?: Record<string, number> },
  ): Promise<FinalizedEventFixture>;
}

export interface EventApiClientOptions {
  request: APIRequestContext;
  /** Per-run unique suffix for every event/team name. */
  runId: string;
  /** Admin bearer token. Optional when the request context already has one. */
  token?: string;
}

const TEAM_LABELS = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'];

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function writeBody(
  event: ApiEvent,
  overrides: Partial<WritableEvent>,
): WritableEvent {
  const {
    id: _id,
    version: _version,
    signUpStats: _signUpStats,
    championTeamId: _championTeamId,
    ...writable
  } = event;
  return { ...writable, ...overrides };
}

/**
 * Create a client over an existing Playwright request context. The event API
 * is always addressed by absolute `config.eventApiUrl` URLs so the client
 * works from both the `api` and `chromium` projects (whose baseURLs differ).
 */
export function createEventClient({
  request,
  runId,
  token,
}: EventApiClientOptions): EventApiClient {
  let seq = 0;

  function nextName(label: string): string {
    return `E2E ${runId} ${label}`;
  }

  async function call(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<APIResponse> {
    return request.fetch(`${config.eventApiUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      data: body,
    });
  }

  async function ok<T>(res: APIResponse, what: string): Promise<T> {
    if (!res.ok()) {
      throw new Error(
        `${what} failed with HTTP ${res.status()}: ${await res.text()}`,
      );
    }
    return (await res.json()) as T;
  }

  async function getEvent(eventId: string): Promise<ApiEvent> {
    const body = await ok<{ event: ApiEvent }>(
      await call('GET', `/events/v1/${eventId}`),
      `GET event ${eventId}`,
    );
    return body.event;
  }

  async function getGames(eventId: string): Promise<ApiGame[]> {
    const body = await ok<{ games: ApiGame[] }>(
      await call('GET', `/events/v1/${eventId}/games`),
      `GET games for ${eventId}`,
    );
    return body.games;
  }

  async function getStandings(eventId: string): Promise<ApiStanding[]> {
    const body = await ok<{ standings: ApiStanding[] }>(
      await call('GET', `/events/v1/${eventId}/standings`),
      `GET standings for ${eventId}`,
    );
    return body.standings;
  }

  async function getBracket(eventId: string): Promise<ApiBracket> {
    return ok<ApiBracket>(
      await call('GET', `/events/v1/${eventId}/bracket`),
      `GET bracket for ${eventId}`,
    );
  }

  async function patchEventRaw(
    eventId: string,
    overrides: Partial<WritableEvent>,
  ): Promise<APIResponse> {
    const current = await getEvent(eventId);
    return call(
      'PATCH',
      `/events/v1/${eventId}`,
      writeBody(current, overrides),
    );
  }

  async function patchEvent(
    eventId: string,
    overrides: Partial<WritableEvent>,
  ): Promise<ApiEvent> {
    const body = await ok<{ event: ApiEvent }>(
      await patchEventRaw(eventId, overrides),
      `PATCH event ${eventId}`,
    );
    return body.event;
  }

  async function putGameResultRaw(
    eventId: string,
    gameNo: number,
    body: Record<string, unknown>,
  ): Promise<APIResponse> {
    return call('PUT', `/events/v1/${eventId}/games/${gameNo}/result`, body);
  }

  async function putGameResult(
    eventId: string,
    gameNo: number,
    body: Record<string, unknown>,
  ): Promise<ApiGame> {
    const parsed = await ok<{ game: ApiGame }>(
      await putGameResultRaw(eventId, gameNo, body),
      `PUT result for game ${gameNo}`,
    );
    return parsed.game;
  }

  /** Record COMPLETED scores on a game using its freshest version. */
  async function completeGame(
    eventId: string,
    gameNo: number,
    scores: { scoreA: number; scoreB: number } = { scoreA: 7, scoreB: 5 },
  ): Promise<ApiGame> {
    const current = (await getGames(eventId)).find((g) => g.gameNo === gameNo);
    if (!current) {
      throw new Error(`Game ${gameNo} not found in event ${eventId}`);
    }
    return putGameResult(eventId, gameNo, {
      status: 'COMPLETED',
      scoreA: scores.scoreA,
      scoreB: scores.scoreB,
      version: current.version,
    });
  }

  async function completeQualifyingGames(
    eventId: string,
    scores: { scoreA: number; scoreB: number } = { scoreA: 7, scoreB: 5 },
  ): Promise<ApiGame[]> {
    const games = await getGames(eventId);
    const unresolved = games.filter(
      (game) => game.phase === 'QUALIFYING' && game.status === 'SCHEDULED',
    );
    const completed: ApiGame[] = [];
    for (const game of unresolved) {
      completed.push(await completeGame(eventId, game.gameNo, scores));
    }
    return completed;
  }

  async function generatePlayoffsRaw(
    eventId: string,
    body: Record<string, unknown> = { type: 'SINGLE_ELIMINATION' },
  ): Promise<APIResponse> {
    return call('POST', `/events/v1/${eventId}/playoffs/generate`, body);
  }

  async function generatePlayoffs(
    eventId: string,
    body: Record<string, unknown> = { type: 'SINGLE_ELIMINATION' },
  ): Promise<ApiGame[]> {
    const parsed = await ok<{ games: ApiGame[] }>(
      await generatePlayoffsRaw(eventId, body),
      `POST playoffs/generate for ${eventId}`,
    );
    return parsed.games;
  }

  async function completePlayoffs(eventId: string): Promise<ApiGame[]> {
    // Complete one playable round at a time so advancement can fill the next
    // round. For a four-team field that is semifinals, then the final plus the
    // third-place game. The bound guards against a malformed bracket that
    // never resolves instead of looping forever.
    for (let pass = 0; pass < 8; pass += 1) {
      const playoffs = (await getGames(eventId)).filter(
        (game) => game.phase === 'PLAYOFF',
      );
      const playable = playoffs.filter(
        (game) =>
          game.status === 'SCHEDULED' &&
          game.sideA.teamId != null &&
          game.sideB.teamId != null,
      );
      if (playable.length === 0) break;
      for (const game of playable) {
        await completeGame(eventId, game.gameNo, { scoreA: 7, scoreB: 3 });
      }
    }

    return (await getGames(eventId)).filter((game) => game.phase === 'PLAYOFF');
  }

  const client: EventApiClient = {
    runId,

    async createEvent(options = {}) {
      seq += 1;
      const name = options.name ?? nextName(`Event ${seq}`);
      const body: Record<string, unknown> = {
        name,
        location: {
          name: 'E2E Arena',
          address: {
            street: '123 E2E Way',
            city: 'Testville',
            state: 'CA',
            postalCode: '90210',
            country: 'USA',
          },
        },
        timeZone: 'UTC',
        startTime: daysFromNow(-1),
        endTime: daysFromNow(1),
        registrationCloseTime: daysFromNow(-2),
        registrationOptions: [
          {
            registrationType: 'ByTeam',
            price: { currency: 'USD', amount: 5000 },
          },
        ],
        allowedTeamSizeRange: { min: 2, max: 8 },
      };
      if (options.status) body.status = options.status;
      if (options.playoffFieldSize !== undefined) {
        body.playoffFieldSize = options.playoffFieldSize;
      }
      return ok<ApiEvent>(
        await call('POST', '/events/v1', body),
        'POST create event',
      );
    },

    async createTeam(name, homeCity = 'Testville') {
      return ok<ApiTeam>(
        await call('POST', '/events/v1/teams', { name, homeCity }),
        `POST create team ${name}`,
      );
    },

    async seedTeam(eventId, teamId) {
      const parsed = await ok<{ participation: ApiParticipation }>(
        await call('POST', `/events/v1/${eventId}/teams/${teamId}/seed`),
        `POST seed team ${teamId}`,
      );
      return parsed.participation;
    },

    getEvent,
    getGames,
    getStandings,
    getBracket,
    patchEventRaw,
    patchEvent,

    async startQualifying(eventId) {
      return patchEvent(eventId, { status: 'QUALIFYING' });
    },

    async generateSchedule(eventId, body = { format: 'ROUND_ROBIN' }) {
      const parsed = await ok<{ games: ApiGame[] }>(
        await call('POST', `/events/v1/${eventId}/games/generate`, body),
        `POST games/generate for ${eventId}`,
      );
      return parsed.games;
    },

    completeQualifyingGames,
    putGameResultRaw,
    putGameResult,
    completeGame,
    generatePlayoffsRaw,
    generatePlayoffs,
    completePlayoffs,
    putPlayoffSideRaw: (eventId, gameNo, body) =>
      call('PUT', `/events/v1/${eventId}/games/${gameNo}`, body),

    async setPlayoffFieldSize(eventId, fieldSize) {
      return patchEvent(eventId, { playoffFieldSize: fieldSize });
    },

    async finalizeEvent(eventId) {
      return patchEvent(eventId, { status: 'FINALIZED' });
    },

    async seedQualifyingEvent(teamCount = 4) {
      const event = await client.createEvent();
      const teams: ApiTeam[] = [];
      for (let i = 0; i < teamCount; i += 1) {
        const label = TEAM_LABELS[i] ?? `Team ${i + 1}`;
        teams.push(await client.createTeam(nextName(label)));
      }
      for (const team of teams) {
        await client.seedTeam(event.id, team.id);
      }
      await client.startQualifying(event.id);
      await client.generateSchedule(event.id);
      await client.completeQualifyingGames(event.id);
      return {
        event: await client.getEvent(event.id),
        teams,
        standings: await client.getStandings(event.id),
        games: await client.getGames(event.id),
      };
    },

    async seedFinalizedEvent(teamCount = 4, circuit) {
      const qualifying = await client.seedQualifyingEvent(teamCount);
      const eventId = qualifying.event.id;

      await client.setPlayoffFieldSize(eventId, teamCount);
      await client.generatePlayoffs(eventId);
      const playoffGames = await client.completePlayoffs(eventId);

      const beforeFinalize = await client.getEvent(eventId);
      if (beforeFinalize.status !== 'PLAYOFFS') {
        throw new Error(
          `Expected event ${eventId} to be PLAYOFFS before finalizing, got ${beforeFinalize.status}`,
        );
      }

      if (circuit) {
        await client.patchEvent(eventId, {
          circuitId: circuit.circuitId,
          ...(circuit.pointsOverride
            ? { circuitPointsOverride: circuit.pointsOverride }
            : {}),
        });
      }

      await client.finalizeEvent(eventId);

      const bracket = await client.getBracket(eventId);
      if (!bracket.championTeamId) {
        throw new Error(`Bracket for ${eventId} has no champion`);
      }
      const champion = bracket.placement.find((row) => row.placement === 1);
      const runnerUp = bracket.placement.find((row) => row.placement === 2);
      const championName =
        champion?.teamName ??
        qualifying.teams.find((t) => t.id === bracket.championTeamId)?.name;
      if (!championName) {
        throw new Error(`Could not resolve champion name for ${eventId}`);
      }

      return {
        ...qualifying,
        eventId,
        eventName: qualifying.event.name,
        event: await client.getEvent(eventId),
        playoffGames,
        bracket,
        championTeamId: bracket.championTeamId,
        championName,
        runnerUpName: runnerUp?.teamName ?? '',
        placements: bracket.placement,
        finalStandings: await client.getStandings(eventId),
      };
    },
  };

  return client;
}
