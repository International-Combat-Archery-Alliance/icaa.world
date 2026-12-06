import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

type SetQueryParamValue<T extends string> = (
  value: T | null | undefined,
) => void;

/**
 * Keeps a single string selection in sync with a URL query parameter.
 *
 * - Reads the parameter, falling back to `defaultValue` when it is missing or
 *   empty.
 * - Writes with `replace` semantics by default so selections do not add browser
 *   history entries.
 * - Removes the parameter when the value is cleared or equals the default.
 * - Preserves the other query parameters and the URL hash.
 */
export function useQueryParamState<T extends string = string>(
  key: string,
  defaultValue?: T,
): readonly [T | undefined, SetQueryParamValue<T>] {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const rawValue = searchParams.get(key);
  const value =
    rawValue === null || rawValue === '' ? defaultValue : (rawValue as T);

  const setValue = useCallback(
    (nextValue: T | null | undefined) => {
      const nextSearchParams = new URLSearchParams(searchParams);

      if (
        nextValue === null ||
        nextValue === undefined ||
        nextValue === '' ||
        nextValue === defaultValue
      ) {
        nextSearchParams.delete(key);
      } else {
        nextSearchParams.set(key, nextValue);
      }

      const search = nextSearchParams.toString();

      // `useSearchParams`'s setter navigates to a search-only URL, which drops
      // the hash the admin page uses for its active tab. Navigate explicitly so
      // the pathname and hash stay intact alongside the other query params.
      navigate(
        {
          pathname: location.pathname,
          search: search === '' ? '' : `?${search}`,
          hash: location.hash,
        },
        { replace: true },
      );
    },
    [
      defaultValue,
      key,
      location.hash,
      location.pathname,
      navigate,
      searchParams,
    ],
  );

  return [value, setValue];
}
