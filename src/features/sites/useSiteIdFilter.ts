import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSites } from './hooks';

const ALL_SITES = 'ALL';

/**
 * Connects the `siteId` URL parameter to a list page that filters by site name (S1, S9).
 * The filter follows a rename. An unknown or deleted id falls back to all sites and is reported
 * as missing. Choosing another site on the page drops the parameter.
 */
export function useSiteIdFilter(currentName: string | undefined, apply: (name: string) => void) {
  const [searchParams] = useSearchParams();
  const urlId = searchParams.get('siteId');
  const { sites } = useSites();
  const [siteId, setSiteId] = useState(urlId);
  const [seenUrlId, setSeenUrlId] = useState(urlId);
  if (urlId !== seenUrlId) {
    setSeenUrlId(urlId);
    if (urlId) setSiteId(urlId);
  }
  const nameOf = (id: string | null) => (id ? (sites.find((site) => site.id === id)?.name ?? ALL_SITES) : undefined);
  const target = nameOf(siteId);
  const applied = useRef<string | undefined>(undefined);
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });
  // True once the page filter has shown the target, so a later difference is the person's choice.
  const reached = useRef(false);
  useEffect(() => {
    if (!target) {
      applied.current = undefined;
      return;
    }
    if (applied.current !== target) {
      applied.current = target;
      reached.current = false;
      if (currentName !== target) applyRef.current(target);
    }
    if (currentName === target) reached.current = true;
    else if (reached.current) {
      // The person picked another site on this page.
      reached.current = false;
      setSiteId(null);
    }
  }, [target, currentName]);

  return {
    siteId,
    missing: Boolean(siteId) && !sites.some((site) => site.id === siteId),
    /** Site filter name for a URL, used when a page reads its state from the address. */
    nameFor: (params: URLSearchParams) => nameOf(params.get('siteId')),
    /** Keeps the parameter in the address while the page still filters by that site. */
    write: (params: URLSearchParams) => {
      if (!siteId) return;
      params.set('siteId', siteId);
      params.delete('site');
    },
  };
}
