import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSites } from '@/features/sites/hooks';
import { useCategories, useFeatureStates } from './hooks';
import { DEFAULT_LIST_QUERY, buildListParams, parseListQuery, type ListQuery, type ListSortKey } from './rules';

/** List filters, sort and page kept in the address. Any change of filter returns to page one. */
export function useListQuery(categoryCodes: readonly string[]) {
  const [params, setParams] = useSearchParams();
  const { sites } = useSites();
  const { featureStates } = useFeatureStates();
  const { categories } = useCategories();
  const parse = useCallback(
    (from: URLSearchParams) =>
      parseListQuery(from, {
        categories: categoryCodes,
        siteIds: sites.map((site) => site.id),
        featureStates: featureStates.map((state) => state.code),
      }),
    [sites, featureStates, categoryCodes],
  );
  const { query, unknownSite } = useMemo(() => parse(params), [params, parse]);
  // The address bar is read at the moment of the change, so two quick changes both count.
  const update = useCallback(
    (patch: Partial<ListQuery>) => setParams(buildListParams({ ...parse(new URLSearchParams(window.location.search)).query, page: 1, ...patch }), { replace: true }),
    [parse, setParams],
  );
  const onSort = useCallback((sort: ListSortKey) => update({ sort, direction: query.sort === sort && query.direction === 'asc' ? 'desc' : 'asc' }), [query, update]);
  const clear = useCallback(() => update({ ...DEFAULT_LIST_QUERY, status: query.status, sort: query.sort, direction: query.direction, pageSize: query.pageSize }), [query, update]);
  const categoryOptions = categories.filter((category) => categoryCodes.includes(category.code)).map((category) => ({ value: category.code, label: `${category.code}, ${category.name}` }));
  return { query, unknownSite, update, onSort, clear, sites, featureStates, categoryOptions };
}
