import { useMemo } from 'react';
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  deleteEventsV1EventIdGamesGameNoMutation,
  deleteEventsV1EventIdTeamsTeamIdMutation,
  getEventsV1EventIdBracketOptions,
  getEventsV1EventIdBracketProjectionOptions,
  getEventsV1EventIdBracketProjectionQueryKey,
  getEventsV1EventIdBracketQueryKey,
  getEventsV1EventIdGamesOptions,
  getEventsV1EventIdGamesQueryKey,
  getEventsV1EventIdRegistrationsInfiniteOptions,
  getEventsV1EventIdStandingsOptions,
  getEventsV1EventIdStandingsQueryKey,
  getEventsV1EventIdTeamsOptions,
  getEventsV1EventIdTeamsQueryKey,
  getEventsV1IdOptions,
  getEventsV1IdQueryKey,
  getEventsV1InfiniteOptions,
  getEventsV1TeamsInfiniteOptions,
  patchEventsV1IdMutation,
  patchEventsV1TeamsByIdTeamIdMutation,
  postEventsV1EventIdGamesGenerateMutation,
  postEventsV1EventIdGamesMutation,
  postEventsV1EventIdPlayoffsGenerateMutation,
  postEventsV1EventIdRegistrationsMutation,
  postEventsV1EventIdTeamsTeamIdSeedMutation,
  postEventsV1Mutation,
  postEventsV1TeamsMutation,
  putEventsV1EventIdGamesGameNoMutation,
  putEventsV1EventIdGamesGameNoFormatMutation,
  putEventsV1EventIdGamesGameNoResultMutation,
} from '@/api/events/@tanstack/react-query.gen';
import { client } from '@/api/events/client.gen';
import '@/context/eventQueryClientContext';
import type {
  Bracket,
  Event,
  EventTeam,
  Game,
  GetEventsV1EventIdRegistrationsResponse,
  GetEventsV1Response,
  GetEventsV1TeamsResponse,
  PlayoffPlacement,
  Standing,
  Team,
} from '@/api/events';

export type {
  Bracket,
  Event,
  EventTeam,
  Game,
  PlayoffPlacement,
  Standing,
  Team,
};

const LIVE_REVALIDATE_MS = 5 * 60 * 1000;

// The event PATCH body is the writable Event shape only: `id`, `version`,
// `signUpStats`, and `championTeamId` are read-only and the OpenAPI validator
// rejects them.
export function writableEventOf(event: Event): Event {
  const {
    id: _id,
    version: _version,
    signUpStats: _signUpStats,
    championTeamId: _championTeamId,
    ...writable
  } = event;
  return writable as Event;
}

export function liveRevalidateInterval(eventStatus: Event['status']) {
  return eventStatus === 'QUALIFYING' || eventStatus === 'PLAYOFFS'
    ? LIVE_REVALIDATE_MS
    : false;
}

export function useGetGames(
  eventId: string | undefined,
  refetchInterval: number | false = false,
) {
  return useQuery({
    ...getEventsV1EventIdGamesOptions({
      path: { eventId: eventId ?? '' },
    }),
    enabled: !!eventId,
    refetchInterval,
  });
}

export function useGetStandings(
  eventId: string | undefined,
  refetchInterval: number | false = false,
) {
  return useQuery({
    ...getEventsV1EventIdStandingsOptions({
      path: { eventId: eventId ?? '' },
    }),
    enabled: !!eventId,
    refetchInterval,
  });
}

export function useGetBracket(
  eventId: string | undefined,
  refetchInterval: number | false = false,
) {
  return useQuery({
    ...getEventsV1EventIdBracketOptions({
      path: { eventId: eventId ?? '' },
    }),
    enabled: !!eventId,
    refetchInterval,
  });
}

export function useGetProjectedBracket(
  eventId: string | undefined,
  refetchInterval: number | false = false,
) {
  return useQuery({
    ...getEventsV1EventIdBracketProjectionOptions({
      path: { eventId: eventId ?? '' },
    }),
    enabled: !!eventId,
    refetchInterval,
  });
}

export function useGetEvent(eventId: string | undefined) {
  return useQuery({
    ...getEventsV1IdOptions({ path: { id: eventId ?? '' } }),
    enabled: !!eventId,
  });
}

export function useGetEvents(limit: number = 10) {
  return useInfiniteQuery({
    ...getEventsV1InfiniteOptions({ query: { limit } }),
    initialPageParam: { query: { cursor: undefined } },
    getNextPageParam: (lastPage: GetEventsV1Response) => lastPage.cursor,
  });
}

export function useGetAllTeams() {
  return useInfiniteQuery({
    ...getEventsV1TeamsInfiniteOptions({ query: { limit: 50 } }),
    initialPageParam: { query: { cursor: undefined } },
    getNextPageParam: (lastPage: GetEventsV1TeamsResponse) => lastPage.cursor,
  });
}

export function useTeamColorMap(eventId: string) {
  const { data } = useGetEventTeams(eventId);

  return useMemo(() => {
    const map = new Map<string, string[]>();
    for (const eventTeam of data?.teams ?? []) {
      map.set(eventTeam.team.id, eventTeam.team.colors ?? []);
    }
    return map;
  }, [data]);
}

export function useAllTeamsColorMap() {
  const { data } = useGetAllTeams();

  return useMemo(() => {
    const map = new Map<string, string[]>();
    for (const team of data?.pages.flatMap((page) => page.teams) ?? []) {
      map.set(team.id, team.colors ?? []);
    }
    return map;
  }, [data]);
}

export function useGetEventTeams(eventId: string | undefined) {
  return useQuery({
    ...getEventsV1EventIdTeamsOptions({
      path: { eventId: eventId ?? '' },
    }),
    enabled: !!eventId,
  });
}

export function useSeedEventTeam() {
  return useMutation(postEventsV1EventIdTeamsTeamIdSeedMutation());
}

export function useRemoveEventTeam() {
  return useMutation(deleteEventsV1EventIdTeamsTeamIdMutation());
}

export function useInvalidateEventTeams() {
  const queryClient = useQueryClient();

  return (eventId: string) => {
    void queryClient.invalidateQueries({
      queryKey: getEventsV1EventIdTeamsQueryKey({ path: { eventId } }),
    });
  };
}

export function useCreateTeam() {
  return useMutation(postEventsV1TeamsMutation());
}

export function useUpdateTeam() {
  return useMutation(patchEventsV1TeamsByIdTeamIdMutation());
}

export function useUpdateEventDataAfterMutate() {
  const tanstackClient = useQueryClient();

  return (event: Event) => {
    tanstackClient.setQueryData(
      getEventsV1IdQueryKey({ client, path: { id: event.id } }),
      (old: { event: Event } | undefined) => {
        if (!old) return { event };
        return {
          event: {
            ...old.event,
            ...event,
          },
        };
      },
    );
    // Match every cached event list regardless of the requested `limit`.
    tanstackClient.setQueriesData<InfiniteData<GetEventsV1Response>>(
      { queryKey: [{ _id: 'getEventsV1' }] },
      (oldEvents) => {
        if (!oldEvents?.pages) return oldEvents;
        return {
          ...oldEvents,
          pages: oldEvents.pages.map((page) => ({
            ...page,
            data: page.data.map((v) => (v.id === event.id ? event : v)),
          })),
        };
      },
    );
  };
}

export function useRegisterForEventWithPayment() {
  return useMutation(postEventsV1EventIdRegistrationsMutation());
}

export function useCreateEvent() {
  return useMutation(postEventsV1Mutation());
}

export function useGetRegistrations(
  eventId: string | undefined,
  limit: number = 10,
) {
  return useInfiniteQuery({
    ...getEventsV1EventIdRegistrationsInfiniteOptions({
      path: { eventId: eventId ?? '' },
      query: { limit },
    }),
    enabled: !!eventId,
    initialPageParam: {
      path: { eventId: eventId ?? '' },
      query: { limit, cursor: undefined },
    },
    getNextPageParam: (lastPage: GetEventsV1EventIdRegistrationsResponse) =>
      lastPage.cursor,
  });
}

export function useUpdateEvent() {
  return useMutation(patchEventsV1IdMutation());
}

export function useGenerateSchedule() {
  return useMutation(postEventsV1EventIdGamesGenerateMutation());
}

export function useGeneratePlayoffs() {
  const invalidateSchedule = useInvalidateEventSchedule();

  return useMutation({
    ...postEventsV1EventIdPlayoffsGenerateMutation(),
    onSuccess: (_data, variables) => {
      invalidateSchedule(variables.path.eventId);
    },
  });
}

export function useUpdateGameScore() {
  return useMutation(putEventsV1EventIdGamesGameNoResultMutation());
}

export function useCreateGame() {
  return useMutation(postEventsV1EventIdGamesMutation());
}

export function useUpdateGameSchedule() {
  return useMutation(putEventsV1EventIdGamesGameNoMutation());
}

export function useUpdateGameFormat() {
  return useMutation(putEventsV1EventIdGamesGameNoFormatMutation());
}

export function useDeleteGame() {
  return useMutation(deleteEventsV1EventIdGamesGameNoMutation());
}

export function useInvalidateEventSchedule() {
  const tanstackClient = useQueryClient();

  return (eventId: string) => {
    void tanstackClient.invalidateQueries({
      queryKey: getEventsV1EventIdGamesQueryKey({ path: { eventId } }),
    });
    void tanstackClient.invalidateQueries({
      queryKey: getEventsV1EventIdStandingsQueryKey({ path: { eventId } }),
    });
    void tanstackClient.invalidateQueries({
      queryKey: getEventsV1EventIdBracketQueryKey({ path: { eventId } }),
    });
    void tanstackClient.invalidateQueries({
      queryKey: getEventsV1EventIdBracketProjectionQueryKey({
        path: { eventId },
      }),
    });
  };
}
