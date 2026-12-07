import { useCallback } from 'react';
import { useLocalStorage } from 'react-use';
import { useQueryParamState } from '@/hooks/useQueryParamState';

const MY_TEAM_STORAGE_KEY = 'icaa.world.myTeam';

/**
 * Tracks the team a visitor follows. The selection lives in the URL (`?team=`)
 * so a player can share a filtered schedule, and in local storage so it
 * survives navigation back to the event.
 */
export function useMyTeam(): readonly [
  string | undefined,
  (teamId: string | undefined) => void,
] {
  const [urlTeam, setUrlTeam] = useQueryParamState<string>('team');
  const [storedTeam, setStoredTeam, removeStoredTeam] =
    useLocalStorage<string>(MY_TEAM_STORAGE_KEY);

  const setTeam = useCallback(
    (teamId: string | undefined) => {
      setUrlTeam(teamId);
      if (teamId) {
        setStoredTeam(teamId);
      } else {
        removeStoredTeam();
      }
    },
    [removeStoredTeam, setStoredTeam, setUrlTeam],
  );

  return [urlTeam ?? storedTeam, setTeam] as const;
}
