#!/usr/bin/env bun
/**
 * Local demo seed for the ICAA events UI.
 *
 * Seeds two circuits (with logos), 12 teams (with colors), nine finalized
 * events with varied playoff placements, and two upcoming events — enough to
 * exercise the circuit standings, per-event points breakdown, team-color
 * avatars, sign-up CTAs, and the standalone-events strip.
 *
 * Auth: reads an admin token from `$ICAA_TOKEN`, else `/tmp/icaa-token.txt`.
 * The token is minted by the real login service via Google OAuth (1h TTL):
 * log in at http://localhost:5173, then copy the `ICAA_ACCESS_TOKEN` cookie
 * from DevTools → Application → Cookies → http://localhost:5173.
 *
 * Usage:
 *   bun run scripts/seed-demo.mjs             # idempotent — skips if seeded
 *   bun run scripts/seed-demo.mjs --reset     # wipe event-registration + reseed
 *
 * Env (all optional):
 *   ICAA_API_BASE          events API base (default http://localhost:3000)
 *   ICAA_DYNAMO_ENDPOINT   DynamoDB local endpoint (default http://localhost:8000)
 *   ICAA_TABLE             table name (default event-registration)
 */

const BASE = process.env.ICAA_API_BASE ?? 'http://localhost:3000';
const DDB = process.env.ICAA_DYNAMO_ENDPOINT ?? 'http://localhost:8000';
const TABLE = process.env.ICAA_TABLE ?? 'event-registration';
const RESET = process.argv.includes('--reset');

const token =
  process.env.ICAA_TOKEN ??
  (await Bun.file('/tmp/icaa-token.txt')
    .text()
    .then((t) => t.trim())
    .catch(() => ''));

if (!token) {
  console.error(
    'No admin token found. Set $ICAA_TOKEN or write it to /tmp/icaa-token.txt.\n' +
      'Get one: log in at http://localhost:5173, then copy the `ICAA_ACCESS_TOKEN`\n' +
      'cookie (DevTools → Application → Cookies → http://localhost:5173).',
  );
  process.exit(1);
}

const AUTH = {
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
};

async function req(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: AUTH,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok)
    throw new Error(
      `${method} ${path} -> ${res.status}: ${text.slice(0, 400)}`,
    );
  return text ? JSON.parse(text) : {};
}

async function patchEvent(eventId, overrides) {
  const r = await req('GET', `/events/v1/${eventId}`);
  const ev = r.event ?? r;
  const {
    id: _id,
    version: _version,
    signUpStats: _signUpStats,
    championTeamId: _championTeamId,
    ...writable
  } = ev;
  await req('PATCH', `/events/v1/${eventId}`, { ...writable, ...overrides });
}

async function games(eventId) {
  const r = await req('GET', `/events/v1/${eventId}/games`);
  return r.games ?? r;
}

async function ddb(op, body) {
  const res = await fetch(DDB + '/', {
    method: 'POST',
    headers: {
      'X-Amz-Target': `DynamoDB_20120810.${op}`,
      'Content-Type': 'application/x-amz-json-1.0',
    },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (res.status >= 400)
    throw new Error(
      `DynamoDB ${op} -> ${res.status}: ${JSON.stringify(json).slice(0, 200)}`,
    );
  return json;
}

async function resetTable() {
  // Drop the table if it exists.
  try {
    await ddb('DeleteTable', { TableName: TABLE });
    console.log(`deleted ${TABLE}`);
    for (let i = 0; i < 40; i++) {
      try {
        await ddb('DescribeTable', { TableName: TABLE });
      } catch {
        break; // ResourceNotFound — table is gone
      }
      await Bun.sleep(500);
    }
  } catch (e) {
    if (!String(e).includes('ResourceNotFound')) throw e;
  }

  await ddb('CreateTable', {
    TableName: TABLE,
    BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [
      { AttributeName: 'PK', AttributeType: 'S' },
      { AttributeName: 'SK', AttributeType: 'S' },
      { AttributeName: 'GSI1PK', AttributeType: 'S' },
      { AttributeName: 'GSI1SK', AttributeType: 'S' },
      { AttributeName: 'GSI2PK', AttributeType: 'S' },
      { AttributeName: 'GSI2SK', AttributeType: 'S' },
    ],
    KeySchema: [
      { AttributeName: 'PK', KeyType: 'HASH' },
      { AttributeName: 'SK', KeyType: 'RANGE' },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: 'GSI1',
        KeySchema: [
          { AttributeName: 'GSI1PK', KeyType: 'HASH' },
          { AttributeName: 'GSI1SK', KeyType: 'RANGE' },
        ],
        Projection: { ProjectionType: 'ALL' },
      },
      {
        IndexName: 'GSI2',
        KeySchema: [
          { AttributeName: 'GSI2PK', KeyType: 'HASH' },
          { AttributeName: 'GSI2SK', KeyType: 'RANGE' },
        ],
        Projection: { ProjectionType: 'ALL' },
      },
    ],
  });
  console.log(`created ${TABLE}`);

  for (let i = 0; i < 40; i++) {
    const d = await ddb('DescribeTable', { TableName: TABLE }).catch(
      () => null,
    );
    if (d?.Table?.TableStatus === 'ACTIVE') return;
    await Bun.sleep(500);
  }
  throw new Error('table did not reach ACTIVE');
}

const LOGO = {
  season: 'https://assets.icaa.world/375064f9-1a36-4379-9d65-5b2dd9c83511.png',
  fall: 'https://assets.icaa.world/d032da9e-577e-4ffc-896a-e54f4dc5b125.png',
};
const EVENT_LOGOS = [
  'https://assets.icaa.world/9b620ac1-2e66-4dbb-92d1-3871567b6315.png',
  'https://assets.icaa.world/2c08b620-1f87-4f55-8a73-a3813a6d9f7c.webp',
  'https://assets.icaa.world/bb68c9ac-491f-4c27-bb1f-1c482be70fbe.webp',
];

const DEFAULT_POINTS = {
  1: 100,
  2: 80,
  3: 65,
  4: 55,
  5: 45,
  6: 35,
  7: 25,
  8: 15,
};

const SEASON_TEAMS = [
  {
    name: 'Boston Renegades',
    homeCity: 'Boston, MA',
    colors: ['#C8102E', '#1D3557'],
  },
  {
    name: 'New York Rangers',
    homeCity: 'New York, NY',
    colors: ['#0038A8', '#CE1126'],
  },
  {
    name: 'Chicago Vipers',
    homeCity: 'Chicago, IL',
    colors: ['#00693C', '#FDB827'],
  },
  {
    name: 'LA Storm',
    homeCity: 'Los Angeles, CA',
    colors: ['#552583', '#FDB927'],
  },
  {
    name: 'Ottawa Archers',
    homeCity: 'Ottawa, ON',
    colors: ['#8B0000', '#111111'],
  },
  {
    name: 'Toronto Titans',
    homeCity: 'Toronto, ON',
    colors: ['#00205B', '#69BE28'],
  },
];
const FALL_TEAMS = [
  {
    name: 'Miami Outlaws',
    homeCity: 'Miami, FL',
    colors: ['#F26D21', '#00A9B7'],
  },
  {
    name: 'Seattle Falcons',
    homeCity: 'Seattle, WA',
    colors: ['#69BE28', '#002244'],
  },
  {
    name: 'Denver Wolves',
    homeCity: 'Denver, CO',
    colors: ['#8B4513', '#FFB81C'],
  },
  {
    name: 'Austin Stampede',
    homeCity: 'Austin, TX',
    colors: ['#B4975A', '#000000'],
  },
  {
    name: 'Dallas Dragoons',
    homeCity: 'Dallas, TX',
    colors: ['#0072CE', '#C0C0C0'],
  },
  {
    name: 'Phoenix Fury',
    homeCity: 'Phoenix, AZ',
    colors: ['#5F259F', '#FF7A00'],
  },
];

const teamId = {};

async function createTeams() {
  for (const team of [...SEASON_TEAMS, ...FALL_TEAMS]) {
    const t = await req('POST', '/events/v1/teams', {
      name: team.name,
      homeCity: team.homeCity,
    });
    const id = t.id ?? t.team?.id;
    const version = t.version ?? t.team?.version;
    await req('PATCH', `/events/v1/teams/by-id/${id}`, {
      version,
      colors: team.colors,
    });
    teamId[team.name] = id;
  }
  console.log(`teams: ${Object.keys(teamId).length}`);
}

async function finalizeEvent(name, orderedNames, circuitId, opts = {}) {
  const ev = await req('POST', '/events/v1', {
    name,
    imageName: opts.logo,
    location: {
      name: 'Archery Games Arena',
      address: {
        street: '1 Arena Way',
        city: 'Demo City',
        state: 'CA',
        postalCode: '90210',
        country: 'USA',
      },
    },
    timeZone: 'UTC',
    startTime: opts.start,
    endTime: opts.end,
    registrationCloseTime: opts.regClose,
    registrationOptions: [
      { registrationType: 'ByTeam', price: { currency: 'USD', amount: 5000 } },
    ],
    allowedTeamSizeRange: { min: 2, max: 8 },
  });
  const id = ev.id ?? ev.event?.id;

  for (const n of orderedNames)
    await req('POST', `/events/v1/${id}/teams/${teamId[n]}/seed`);

  // Earlier in orderedNames = stronger; award wins by strength so placements vary per event.
  const strength = {};
  orderedNames.forEach((n, i) => {
    strength[teamId[n]] = i;
  });
  const result = (g) => {
    const a = strength[g.sideA?.teamId];
    const b = strength[g.sideB?.teamId];
    const aWins = a < b;
    return { scoreA: aWins ? 7 : 3, scoreB: aWins ? 3 : 7 };
  };

  await patchEvent(id, { status: 'QUALIFYING' });
  await req('POST', `/events/v1/${id}/games/generate`, {
    format: 'ROUND_ROBIN',
  });
  for (const g of await games(id)) {
    if (
      g.phase === 'QUALIFYING' &&
      g.status === 'SCHEDULED' &&
      g.sideA?.teamId != null &&
      g.sideB?.teamId != null
    ) {
      await req('PUT', `/events/v1/${id}/games/${g.gameNo}/result`, {
        status: 'COMPLETED',
        ...result(g),
        version: g.version,
      });
    }
  }

  await patchEvent(id, { playoffFieldSize: 4 });
  await req('POST', `/events/v1/${id}/playoffs/generate`, {
    type: 'SINGLE_ELIMINATION',
  });
  for (let pass = 0; pass < 12; pass++) {
    const playable = (await games(id)).filter(
      (g) =>
        g.phase === 'PLAYOFF' &&
        g.status === 'SCHEDULED' &&
        g.sideA?.teamId != null &&
        g.sideB?.teamId != null,
    );
    if (!playable.length) break;
    for (const g of playable) {
      await req('PUT', `/events/v1/${id}/games/${g.gameNo}/result`, {
        status: 'COMPLETED',
        ...result(g),
        version: g.version,
      });
    }
  }

  if (circuitId) await patchEvent(id, { circuitId });
  if (opts.override)
    await patchEvent(id, { circuitPointsOverride: opts.override });
  await patchEvent(id, { status: 'FINALIZED' });
  return id;
}

function rotate(a, k) {
  return a.slice(k).concat(a.slice(0, k));
}

async function main() {
  if (RESET) await resetTable();
  else {
    const existing = await req('GET', '/events/v1/circuits');
    const circuits = existing.circuits ?? existing.data ?? [];
    if (circuits.length > 0) {
      console.log(
        'Data already seeded; skipping. Use `--reset` to wipe and reseed.',
      );
      return;
    }
  }

  const season = await req('POST', '/events/v1/circuits', {
    name: '2026 Season Circuit',
    startDate: '2026-01-01T00:00:00Z',
    endDate: '2026-12-31T00:00:00Z',
    imageName: LOGO.season,
    defaultPoints: DEFAULT_POINTS,
  });
  const fall = await req('POST', '/events/v1/circuits', {
    name: '2026 Fall Circuit',
    startDate: '2026-08-01T00:00:00Z',
    endDate: '2027-02-28T00:00:00Z',
    imageName: LOGO.fall,
    defaultPoints: DEFAULT_POINTS,
  });
  const seasonId = season.id ?? season.circuit?.id;
  const fallId = fall.id ?? fall.circuit?.id;

  await createTeams();

  const seasonNames = [
    'Boston Championships',
    'New York Open',
    'Northeast Invitational',
    'Atlantic Clash',
    'Season Finals',
  ];
  const seasonTeamNames = SEASON_TEAMS.map((t) => t.name);
  for (let i = 0; i < seasonNames.length; i++) {
    await finalizeEvent(seasonNames[i], rotate(seasonTeamNames, i), seasonId, {
      logo: EVENT_LOGOS[i % EVENT_LOGOS.length],
      start: `2026-0${i + 1}-05T00:00:00Z`,
      end: `2026-0${i + 1}-12T00:00:00Z`,
      regClose: `2025-12-${20 + i}T00:00:00Z`,
      override:
        i === seasonNames.length - 1
          ? { 1: 120, 2: 95, 3: 75, 4: 60, 5: 50, 6: 40 }
          : undefined,
    });
    console.log(`season event ${i + 1}/${seasonNames.length} done`);
  }

  const fallNames = [
    'Austin Roundup',
    'Denver High Noon',
    'Pacific Brawl',
    'West Coast Championship',
  ];
  const fallTeamNames = FALL_TEAMS.map((t) => t.name);
  for (let i = 0; i < fallNames.length; i++) {
    await finalizeEvent(fallNames[i], rotate(fallTeamNames, i + 1), fallId, {
      logo: EVENT_LOGOS[(i + 1) % EVENT_LOGOS.length],
      start: `2026-09-${String(5 + i * 4).padStart(2, '0')}T00:00:00Z`,
      end: `2026-09-${String(12 + i * 4).padStart(2, '0')}T00:00:00Z`,
      regClose: `2026-08-${String(25 + i).padStart(2, '0')}T00:00:00Z`,
    });
    console.log(`fall event ${i + 1}/${fallNames.length} done`);
  }

  for (const [name, start, end, logo] of [
    [
      'Spring Open 2027',
      '2027-01-15T00:00:00Z',
      '2027-01-17T00:00:00Z',
      EVENT_LOGOS[0],
    ],
    [
      'National Championships 2027',
      '2027-03-20T00:00:00Z',
      '2027-03-22T00:00:00Z',
      EVENT_LOGOS[1],
    ],
  ]) {
    await req('POST', '/events/v1', {
      name,
      imageName: logo,
      location: {
        name: 'Archery Games Arena',
        address: {
          street: '1 Arena Way',
          city: 'Demo City',
          state: 'CA',
          postalCode: '90210',
          country: 'USA',
        },
      },
      timeZone: 'UTC',
      startTime: start,
      endTime: end,
      registrationCloseTime: '2027-01-05T00:00:00Z',
      registrationOptions: [
        {
          registrationType: 'ByTeam',
          price: { currency: 'USD', amount: 5000 },
        },
      ],
      allowedTeamSizeRange: { min: 2, max: 8 },
    });
    console.log(`upcoming: ${name}`);
  }

  console.log('DONE');
}

await main();
