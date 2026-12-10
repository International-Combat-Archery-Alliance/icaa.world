/**
 * Test-only auth stub for the ICAA E2E stack.
 *
 * This is EPHEMERAL LOCAL TEST INFRASTRUCTURE and must never be imported by
 * `src/` or deployed. It generates a fresh 2048-bit RSA keypair on every
 * start (nothing is committed or persisted), serves the JWKS the real
 * services expect at `LOGIN_JWKS_URL`, and mints short-lived RS256 user
 * tokens that the real event-registration and articles APIs accept.
 *
 * Endpoints:
 *   GET  /health
 *   GET  /login/.well-known/jwks.json   (kid "user-e2e")
 *   GET  /login/session                 (real login UserInfo shape)
 *   POST /login/refresh                 (rotates refresh cookie, new access token)
 *   GET  /test-token                    (mint; query overrides)
 *   POST /test-token                    (mint; JSON body overrides)
 *
 * `/test-token` overrides: `userEmail`, `roles` (comma-separated or a JSON
 * array), `expiresIn` seconds. Examples:
 *   /test-token?roles=ADMIN
 *   /test-token?roles=ADMIN,REFEREE&userEmail=ref@icaa.world&expiresIn=600
 *   /test-token?roles=            -> no roles (authenticated, non-admin)
 *
 * Binds 0.0.0.0 so sibling backend containers on the icaa-shared Docker
 * network can reach it via host.docker.internal. Local-only by design.
 */

import { config, portFromUrl } from './config';

const ISSUER = 'icaa.world';
const AUDIENCE = 'icaa-api';
const KID = 'user-e2e';
const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const ALLOWED_ORIGINS = new Set([
  'http://localhost:4173',
  'http://localhost:5173',
]);

interface TokenClaims {
  iss: string;
  aud: string[];
  email: string;
  roles: string[];
  picture: string;
  token_type: 'access';
  iat: number;
  nbf: number;
  exp: number;
}

interface RefreshSession {
  email: string;
  picture: string;
  roles: string[];
}

const keyPair = await crypto.subtle.generateKey(
  {
    name: 'RSASSA-PKCS1-v1_5',
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: 'SHA-256',
  },
  true,
  ['sign', 'verify'],
);

const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
const jwks = {
  keys: [
    {
      kty: 'RSA',
      kid: KID,
      use: 'sig',
      alg: 'RS256',
      n: publicJwk.n,
      e: publicJwk.e,
    },
  ],
};

const refreshSessions = new Map<string, RefreshSession>();

function base64url(input: string | Uint8Array): string {
  return Buffer.from(input).toString('base64url');
}

function decodeSegment<T>(segment: string): T {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T;
}

async function signAccessToken(options: {
  email: string;
  roles: string[];
  picture?: string;
  expiresIn?: number;
}): Promise<{ token: string; claims: TokenClaims }> {
  const now = Math.floor(Date.now() / 1000);
  const ttl = Math.max(60, Math.min(options.expiresIn ?? 3600, 24 * 3600));
  const claims: TokenClaims = {
    iss: ISSUER,
    aud: [AUDIENCE],
    email: options.email,
    roles: options.roles,
    picture: options.picture ?? '',
    token_type: 'access',
    iat: now,
    nbf: now,
    exp: now + ttl,
  };
  const header = { alg: 'RS256', typ: 'JWT', kid: KID };
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(
    JSON.stringify(claims),
  )}`;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    keyPair.privateKey,
    new TextEncoder().encode(signingInput),
  );
  return {
    token: `${signingInput}.${base64url(new Uint8Array(signature))}`,
    claims,
  };
}

async function verifyAccessToken(token: string): Promise<TokenClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = decodeSegment<{ alg?: string; kid?: string }>(parts[0]);
    if (header.alg !== 'RS256' || header.kid !== KID) return null;
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      keyPair.publicKey,
      Buffer.from(parts[2], 'base64url'),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!valid) return null;
    const claims = decodeSegment<TokenClaims>(parts[1]);
    const now = Math.floor(Date.now() / 1000);
    if (
      claims.iss !== ISSUER ||
      !claims.aud.includes(AUDIENCE) ||
      claims.token_type !== 'access' ||
      claims.exp <= now
    ) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

function userInfo(claims: TokenClaims): {
  expiresAt: string;
  profilePicURL: string;
  userEmail: string;
  roles: string[];
} {
  return {
    expiresAt: new Date(claims.exp * 1000).toISOString(),
    profilePicURL: claims.picture,
    userEmail: claims.email,
    roles: claims.roles,
  };
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return undefined;
}

function accessTokenFromRequest(request: Request): string | undefined {
  const accessCookie = readCookie(request, 'ICAA_ACCESS_TOKEN');
  if (accessCookie) return accessCookie;
  const authorization = request.headers.get('authorization');
  if (authorization?.startsWith('Bearer ')) {
    return authorization.slice('Bearer '.length);
  }
  return undefined;
}

function corsHeaders(request: Request): Headers {
  const headers = new Headers();
  const origin = request.headers.get('origin');
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Vary', 'Origin');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    headers.set('Access-Control-Max-Age', '600');
  }
  return headers;
}

function json(
  request: Request,
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  const headers = corsHeaders(request);
  headers.set('Content-Type', 'application/json');
  for (const [key, value] of Object.entries(extraHeaders)) {
    headers.set(key, value);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function errorResponse(
  request: Request,
  status: number,
  message: string,
): Response {
  return json(request, { code: 'AuthError', message }, status);
}

function cookie(name: string, value: string, maxAge: number): string {
  // Mirrors the real login service in local mode: host-only cookie (no
  // Domain attribute), Path=/, HttpOnly, SameSite=Strict, not Secure.
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`;
}

function createRefreshToken(): { id: string; token: string } {
  const id = base64url(crypto.getRandomValues(new Uint8Array(32)));
  // The token value is intentionally opaque; the id is the lookup key.
  return { id, token: id };
}

function parseRoles(value: unknown, present: boolean): string[] {
  if (!present && value === undefined) return ['ADMIN'];
  if (Array.isArray(value)) return value.map(String);
  if (value === '') return [];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map(String);
      } catch {
        // Fall through to comma parsing.
      }
    }
    return trimmed
      .split(',')
      .map((role) => role.trim())
      .filter(Boolean);
  }
  return ['ADMIN'];
}

async function handleMint(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const query = url.searchParams;
  let body: Record<string, unknown> = {};
  if (request.method === 'POST') {
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return json(
        request,
        { code: 'AuthError', message: 'Invalid JSON body' },
        400,
      );
    }
  }

  const userEmail =
    (body.userEmail as string | undefined) ??
    query.get('userEmail') ??
    'e2e-admin@icaa.world';
  const rolesPresent = body.roles !== undefined || query.has('roles');
  const roles = parseRoles(body.roles ?? query.get('roles'), rolesPresent);
  const expiresInValue =
    (body.expiresIn as string | number | undefined) ?? query.get('expiresIn');
  const expiresIn =
    expiresInValue === undefined ? undefined : Number(expiresInValue);

  const { token, claims } = await signAccessToken({
    email: userEmail,
    roles,
    expiresIn: Number.isFinite(expiresIn) ? expiresIn : undefined,
  });
  const refresh = createRefreshToken();
  refreshSessions.set(refresh.id, {
    email: claims.email,
    picture: claims.picture,
    roles: claims.roles,
  });

  const headers = new Headers(corsHeaders(request));
  headers.set('Content-Type', 'application/json');
  headers.append(
    'Set-Cookie',
    cookie('ICAA_ACCESS_TOKEN', token, claims.exp - claims.iat),
  );
  headers.append(
    'Set-Cookie',
    cookie('ICAA_REFRESH_TOKEN', refresh.token, REFRESH_TOKEN_TTL_SECONDS),
  );

  return new Response(
    JSON.stringify({
      token,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
      userInfo: userInfo(claims),
    }),
    { status: 200, headers },
  );
}

async function handleRefresh(request: Request): Promise<Response> {
  const refreshToken = readCookie(request, 'ICAA_REFRESH_TOKEN');
  const session = refreshToken ? refreshSessions.get(refreshToken) : undefined;
  if (!refreshToken || !session) {
    return errorResponse(request, 401, 'Invalid refresh token');
  }

  refreshSessions.delete(refreshToken);
  const { token, claims } = await signAccessToken({
    email: session.email,
    roles: session.roles,
    picture: session.picture,
  });
  const nextRefresh = createRefreshToken();
  refreshSessions.set(nextRefresh.id, session);

  const headers = new Headers(corsHeaders(request));
  headers.set('Content-Type', 'application/json');
  headers.append(
    'Set-Cookie',
    cookie('ICAA_ACCESS_TOKEN', token, claims.exp - claims.iat),
  );
  headers.append(
    'Set-Cookie',
    cookie('ICAA_REFRESH_TOKEN', nextRefresh.token, REFRESH_TOKEN_TTL_SECONDS),
  );
  return new Response(JSON.stringify(userInfo(claims)), {
    status: 200,
    headers,
  });
}

async function handleSession(request: Request): Promise<Response> {
  const token = accessTokenFromRequest(request);
  if (!token) {
    return errorResponse(request, 401, 'User is not logged in');
  }
  const claims = await verifyAccessToken(token);
  if (!claims) {
    return errorResponse(request, 401, 'User is not logged in');
  }
  return json(request, userInfo(claims));
}

async function handleRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (request.method === 'OPTIONS') {
    const origin = request.headers.get('origin');
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return new Response('Origin not allowed', { status: 403 });
    }
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  if (request.method === 'GET' && path === '/health') {
    return json(request, {
      status: 'ok',
      kid: KID,
      issuer: ISSUER,
      audience: [AUDIENCE],
    });
  }
  if (request.method === 'GET' && path === '/login/.well-known/jwks.json') {
    return json(request, jwks, 200, {
      'Cache-Control': 'no-store',
    });
  }
  if (request.method === 'GET' && path === '/login/session') {
    return handleSession(request);
  }
  if (request.method === 'POST' && path === '/login/refresh') {
    return handleRefresh(request);
  }
  if (
    (request.method === 'GET' || request.method === 'POST') &&
    path === '/test-token'
  ) {
    return handleMint(request);
  }

  return json(request, { code: 'NotFound', message: 'Not found' }, 404);
}

const port = portFromUrl(config.authStubUrl);
const server = Bun.serve({
  hostname: '0.0.0.0',
  port,
  fetch: handleRequest,
});

console.log(
  `[e2e-auth-stub] listening on http://0.0.0.0:${server.port} ` +
    `(jwks ${config.authStubUrl}/login/.well-known/jwks.json, kid ${KID})`,
);
