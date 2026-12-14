import type { APIRequestContext, APIResponse } from '@playwright/test';
import { config } from './config';

/**
 * Typed HTTP client for the circuit routes on the event-registration API.
 *
 * Everything here goes through the real running service (routes, OpenAPI
 * validation, auth middleware, DynamoDB Local). Nothing imports Go handlers
 * and nothing is mocked.
 *
 * Contract notes pinned against the circuit backend:
 * - The base path is `/events/v1`, addressed by absolute `config.eventApiUrl`
 *   URLs so the client works from both the `api` and `chromium` projects.
 * - Reads (`listCircuits`, `getCircuit`, `getCircuitStandings`) are public.
 *   Writes (`createCircuit`, `patchCircuit`) need an ADMIN bearer token.
 * - Create returns the `Circuit` directly; get returns `{ circuit }` and is the
 *   only route that populates `circuit.events`.
 * - PATCH is optimistic: `version` is required and a stale version is a 409
 *   `Conflict`. `patchCircuit` reads the current version unless one is given;
 *   `patchCircuitRaw` sends exactly the body a caller supplies.
 */

export type CircuitStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED';

export interface ApiCircuit {
  id: string;
  version: number;
  name: string;
  description?: string;
  startDate: string;
  endDate: string;
  status: CircuitStatus;
  defaultPoints: Record<string, number>;
  /** Member events, ordered by start time; populated only by `getCircuit`. */
  events?: unknown[];
}

export interface ApiCircuitStanding {
  teamId: string;
  teamName: string;
  points: number;
  bestPlacement: number | null;
}

export interface CreateCircuitInput {
  name?: string;
  defaultPoints?: Record<string, number>;
  status?: CircuitStatus;
}

export interface CircuitPatchInput {
  /** Expected version for optimistic concurrency; read first when omitted. */
  version?: number;
  name?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  status?: CircuitStatus;
  defaultPoints?: Record<string, number>;
}

export interface CircuitApiClient {
  readonly runId: string;
  createCircuit(input?: CreateCircuitInput): Promise<ApiCircuit>;
  listCircuits(): Promise<ApiCircuit[]>;
  getCircuit(circuitId: string): Promise<ApiCircuit>;
  patchCircuit(
    circuitId: string,
    overrides: CircuitPatchInput,
  ): Promise<ApiCircuit>;
  patchCircuitRaw(
    circuitId: string,
    body: Record<string, unknown>,
  ): Promise<APIResponse>;
  getCircuitStandings(circuitId: string): Promise<ApiCircuitStanding[]>;
}

export interface CircuitsClientOptions {
  request: APIRequestContext;
  /** Per-run unique suffix for every circuit name. */
  runId: string;
  /** Admin bearer token. Optional when the request context already has one. */
  token?: string;
}

const DEFAULT_POINTS: Record<string, number> = {
  '1': 100,
  '2': 80,
  '3': 65,
  '4': 55,
};

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

/** Create a client over an existing Playwright request context. */
export function createCircuitsClient({
  request,
  runId,
  token,
}: CircuitsClientOptions): CircuitApiClient {
  let seq = 0;

  function nextName(): string {
    return `E2E ${runId} Circuit ${seq}`;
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

  async function getCircuit(circuitId: string): Promise<ApiCircuit> {
    const body = await ok<{ circuit: ApiCircuit }>(
      await call('GET', `/events/v1/circuits/by-id/${circuitId}`),
      `GET circuit ${circuitId}`,
    );
    return body.circuit;
  }

  async function patchCircuitRaw(
    circuitId: string,
    body: Record<string, unknown>,
  ): Promise<APIResponse> {
    return call('PATCH', `/events/v1/circuits/by-id/${circuitId}`, body);
  }

  return {
    runId,

    async createCircuit(input = {}) {
      seq += 1;
      const body: Record<string, unknown> = {
        name: input.name ?? nextName(),
        startDate: daysFromNow(-30),
        endDate: daysFromNow(60),
        defaultPoints: input.defaultPoints ?? { ...DEFAULT_POINTS },
      };
      if (input.status) body.status = input.status;
      return ok<ApiCircuit>(
        await call('POST', '/events/v1/circuits', body),
        'POST create circuit',
      );
    },

    async listCircuits() {
      const body = await ok<{ circuits: ApiCircuit[] }>(
        await call('GET', '/events/v1/circuits'),
        'GET circuits',
      );
      return body.circuits;
    },

    getCircuit,

    async patchCircuit(circuitId, overrides) {
      const version: number =
        overrides.version ?? (await getCircuit(circuitId)).version;
      const body = { version, ...overrides };
      return ok<ApiCircuit>(
        await patchCircuitRaw(circuitId, body),
        `PATCH circuit ${circuitId}`,
      );
    },

    patchCircuitRaw,

    async getCircuitStandings(circuitId) {
      const body = await ok<{ standings: ApiCircuitStanding[] }>(
        await call('GET', `/events/v1/circuits/by-id/${circuitId}/standings`),
        `GET circuit standings for ${circuitId}`,
      );
      return body.standings;
    },
  };
}
