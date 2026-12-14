import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getEventsV1CircuitsByIdCircuitIdOptions,
  getEventsV1CircuitsByIdCircuitIdStandingsOptions,
  getEventsV1CircuitsOptions,
  patchEventsV1CircuitsByIdCircuitIdMutation,
  postEventsV1CircuitsMutation,
} from '@/api/events/@tanstack/react-query.gen';
import '@/context/eventQueryClientContext';
import type {
  Circuit,
  CircuitPoints,
  CircuitStanding,
  CircuitStatus,
} from '@/api/events';

export type { Circuit, CircuitPoints, CircuitStanding, CircuitStatus };

export function useGetCircuits() {
  return useQuery(getEventsV1CircuitsOptions());
}

export function useGetCircuit(circuitId: string | undefined) {
  return useQuery({
    ...getEventsV1CircuitsByIdCircuitIdOptions({
      path: { circuitId: circuitId ?? '' },
    }),
    enabled: !!circuitId,
  });
}

export function useGetCircuitStandings(circuitId: string | undefined) {
  return useQuery({
    ...getEventsV1CircuitsByIdCircuitIdStandingsOptions({
      path: { circuitId: circuitId ?? '' },
    }),
    enabled: !!circuitId,
  });
}

export function useInvalidateCircuits() {
  const queryClient = useQueryClient();

  return () => {
    // Each circuits query group caches under its own `_id` key.
    void queryClient.invalidateQueries({
      queryKey: [{ _id: 'getEventsV1Circuits' }],
    });
    void queryClient.invalidateQueries({
      queryKey: [{ _id: 'getEventsV1CircuitsByIdCircuitId' }],
    });
    void queryClient.invalidateQueries({
      queryKey: [{ _id: 'getEventsV1CircuitsByIdCircuitIdStandings' }],
    });
  };
}

export function useCreateCircuit() {
  const invalidate = useInvalidateCircuits();

  return useMutation({
    ...postEventsV1CircuitsMutation(),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateCircuit() {
  const invalidate = useInvalidateCircuits();

  return useMutation({
    ...patchEventsV1CircuitsByIdCircuitIdMutation(),
    onSuccess: () => invalidate(),
  });
}
