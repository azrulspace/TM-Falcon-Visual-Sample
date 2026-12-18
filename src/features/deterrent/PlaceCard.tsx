import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { getOverviewNetwork } from '@/data/overviewNetwork';
import { PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { useCategories } from '@/features/assets/hooks';
import { LineMap } from '@/features/assets/LineMap';
import { readCategoryColour, readImageryCategoryColour } from '@/features/assets/palette';
import { rollerPath } from '@/features/assets/paths';
import { calendarDate } from '@/features/threats/calendarDate';
import { haversineDistanceMeters } from '@/lib/geo';
import { DETERRENT_CFG } from './config';
import { nearbyRollers } from './rules';
import { useRollers } from './store';

/** Cables farther away than this are left out of the map. */
const LINE_REACH_M = 900;

/** The distribution cables round a place, as lines for the map. */
export function useCableLines(place: { lat: number; lng: number }) {
  const colour = useCategories().getCategory(PROTECTION_CABLE_CODE)?.colour;
  return useMemo(() => {
    const paint = readImageryCategoryColour(colour);
    return getOverviewNetwork()
      .cables.filter((cable) => cable.kind === 'fdcbl' && cable.path.some(([lng, lat]) => haversineDistanceMeters(place, { lat, lng }) <= LINE_REACH_M))
      .map((cable) => ({ id: cable.id, points: cable.path, colour: paint, width: 2.5 }));
  }, [place, colour]);
}

/**
 * The place of a protection or a request: what is already installed within 50 m, and a map with
 * the distribution cables. It shows the facts; the reader judges whether the place needs more.
 */
export function PlaceCard({
  title,
  intro,
  place,
  subject,
  markerName,
  ownKey,
  fromRequestKey,
  note,
}: {
  title: string;
  intro?: string;
  place: { lat: number; lng: number };
  /** Ends the sentence "within 50 m of ...", for example "this protection". */
  subject: string;
  /** Legend text of the marker, for example "This protection (ROL-0004)". */
  markerName: string;
  /** The protection the card is about, which is not listed as a neighbour. */
  ownKey?: string;
  /** The protection that this request led to. */
  fromRequestKey?: string;
  note: string;
}) {
  const rollers = useRollers();
  const { lat, lng } = place;
  const centre = useMemo(() => ({ lat, lng }), [lat, lng]);
  const nearby = useMemo(() => nearbyRollers(rollers, centre, ownKey), [rollers, centre, ownKey]);
  const lines = useCableLines(centre);
  const here = readCategoryColour('purple');
  const reach = readImageryCategoryColour('purple');
  const installed = readCategoryColour('green');
  const marker = useMemo(() => ({ ...centre, colour: here }), [centre, here]);
  const range = useMemo(() => ({ ...centre, metres: DETERRENT_CFG.nearbyMetres, colour: reach }), [centre, reach]);
  // Rollers at one spot share a single chip, so the labels do not cover each other.
  const chips = useMemo(() => {
    const bySpot = new Map(nearby.map((row) => [`${row.lat.toFixed(4)},${row.lng.toFixed(4)}`, row]));
    return [...bySpot.values()].map((row) => ({ id: row.key, lat: row.lat, lng: row.lng, text: row.code, colour: installed }));
  }, [nearby, installed]);
  const focus = useMemo(() => ({ ...centre, zoom: 17 }), [centre]);

  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {intro && <p className="mt-0.5 text-xs text-muted-foreground">{intro}</p>}
      </div>
      <div className="flex flex-col gap-3 p-4 text-xs">
        {nearby.length ? (
          <>
            <p className="text-foreground">
              <strong>{nearby.length}</strong> passive {nearby.length === 1 ? 'protection is' : 'protections are'} already installed within {DETERRENT_CFG.nearbyMetres} m of {subject}.
            </p>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {nearby.map((row) => (
                <li key={row.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <Link to={rollerPath(row.key)} className="rounded font-mono text-link hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">
                      {row.code}
                    </Link>
                    <span className="text-foreground">Roller</span>
                    <span className="text-muted-foreground">on FDCBL · {row.span}</span>
                    {row.key === fromRequestKey && <span className="inline-flex h-6 items-center rounded-[6px] border border-status-online-border bg-status-online-tint px-2 font-medium text-status-online">From this request</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-muted-foreground">Installed {calendarDate(row.installedAt)}</span>
                    <span className="font-semibold tabular-nums text-foreground">{row.metres} m away</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="rounded-lg border border-dashed border-border px-3 py-3 text-muted-foreground">
            No passive protection is installed within {DETERRENT_CFG.nearbyMetres} m of {subject}.
          </p>
        )}
        <LineMap label={`Map of ${subject}`} lines={lines} fitKey={`${lat},${lng}`} focus={focus} marker={marker} range={range} chips={chips} />
        <ul aria-label="Legend" className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: here }} />
            {markerName}
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: installed }} />
            Passive protection already installed
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="size-3 rounded-full border border-dashed" style={{ borderColor: here }} />
            {DETERRENT_CFG.nearbyMetres} m round it
          </li>
        </ul>
        <p className="text-muted-foreground">{note}</p>
      </div>
    </section>
  );
}
