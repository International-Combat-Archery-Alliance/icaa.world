import type { Circuit } from '@/api/events';

// The circuit logo (`imageName`) is additive on the backend and deploys
// after this frontend change; the generated SDK does not type it yet.
// Access it defensively so the UI renders no logo until `bun run codegen`
// picks the field up, then replace `circuitImageName` uses with `circuit.imageName`.
type CircuitWithImageName = Circuit & { imageName?: string | null };

export function circuitImageName(circuit: Circuit): string | undefined {
  const value = (circuit as CircuitWithImageName).imageName;
  return value ? value : undefined;
}
