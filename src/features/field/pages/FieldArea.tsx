import { useMemo } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { Search, TriangleAlert } from 'lucide-react';
import { useEvents } from '@/contexts/EventsContext';
import { formatEventDate } from '@/lib/dateTime';
import { haversineDistanceMeters } from '@/lib/geo';
import { fieldCan } from '../access';
import { AREA_CHECKS, FIELD_CFG } from '../config';
import { useAiInsights, useFieldSiteId } from '../hooks';
import { ActionBar, AreaLevel, FieldCard, ListRow, PlaceCard, PrimaryLink, RowList } from '../parts';
import { FIELD_PATHS } from '../paths';
import { cabinetNear, forecastStreet, streetPlace } from '../place';
import { aiInsights } from '../rules';

const NEAR_ROWS = 4;

/** One AI risk area: where it is, why it is on the list, what to look for, and one thing to do: report what you find. */
export default function FieldArea() {
  const { street = '' } = useParams();
  const { events } = useEvents();
  const siteId = useFieldSiteId();
  const areas = useAiInsights();
  const forecast = forecastStreet(street);
  const area = areas.find((item) => item.street === street) ?? (forecast ? aiInsights([forecast])[0] : null);
  const place = useMemo(() => (forecast ? streetPlace(forecast.street) : null), [forecast]);
  const near = useMemo(
    () =>
      place
        ? events
            .filter((event) => event.threatId === 'animal' && event.siteId === siteId && event.location && haversineDistanceMeters(event.location, place) <= FIELD_CFG.nearAreaM)
            .sort((a, b) => b.captured.localeCompare(a.captured))
            .slice(0, NEAR_ROWS)
        : [],
    [events, siteId, place],
  );
  if (!area) return <Navigate to={FIELD_PATHS.home} replace />;

  const startAt = place && cabinetNear(place);
  return (
    <div className="flex flex-1 flex-col gap-4 animate-in fade-in duration-200">
      <FieldCard title="Why check here" icon={<TriangleAlert className="size-4" strokeWidth={1.5} />} action={<AreaLevel kind={area.kind} />}>
        <p className="text-sm text-foreground">{area.reason}</p>
        {fieldCan('risk.view') && <p className="mt-2 text-xs text-muted-foreground">{`Chance of a fault within a year: ${area.chanceYearPct}%.`}</p>}
      </FieldCard>
      {place && <PlaceCard place={place} title="Where to start" name={startAt ? `Start near cabinet ${startAt}` : undefined} />}
      <FieldCard title="What to look for" icon={<Search className="size-4" strokeWidth={1.5} />}>
        <ul className="space-y-2 text-sm text-foreground">
          {AREA_CHECKS.map((check) => (
            <li key={check} className="flex gap-2.5">
              <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground" />
              {check}
            </li>
          ))}
        </ul>
      </FieldCard>
      {near.length > 0 && (
        <section aria-label="Latest events near here" className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">Latest events near here</h2>
          <RowList label="Latest events near here">
            {near.map((event) => (
              <ListRow
                key={event.id}
                to={FIELD_PATHS.event(event.id)}
                title={event.type}
                detail={
                  <>
                    <span className="font-mono">{event.id}</span> · {formatEventDate(event.captured)}
                  </>
                }
              />
            ))}
          </RowList>
        </section>
      )}
      <ActionBar>
        <PrimaryLink to={FIELD_PATHS.newEvent({ street: area.street })}>Report what you found</PrimaryLink>
      </ActionBar>
    </div>
  );
}
