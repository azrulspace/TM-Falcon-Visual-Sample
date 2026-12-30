import { useMemo } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { ClipboardCheck, Eye } from 'lucide-react';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { impactResult, RESULT_LABELS } from '@/features/deterrent/impact';
import { crossingSummary, latestInspection, openInspection } from '@/features/deterrent/rules';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { fieldCan } from '../access';
import { FieldCard, ListRow, PlaceCard, RowList, cableDetail } from '../parts';
import { FIELD_PATHS } from '../paths';

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="type-18 font-mono font-bold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

/** One cable: the rollers on it, whether they work, and what people saw. No cable length, which is not known. */
export default function FieldSpan() {
  const { cableId } = useParams();
  const { cables } = useAssetsSnapshot();
  const rollers = useRollers();
  const { observations, inspections } = useDeterrent();
  const cable = cables.find((item) => item.id === cableId);
  const own = useMemo(() => rollers.filter((row) => row.cableId === cableId), [rollers, cableId]);
  const keys = new Set(own.map((row) => row.key));
  const seen = observations.filter((item) => keys.has(item.rollerKey));
  const summary = crossingSummary(seen);
  if (!cable) return <Navigate to={FIELD_PATHS.home} replace />;
  const detail = cableDetail(cable);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <FieldCard>
        <p className="font-mono text-sm font-semibold text-foreground">{cable.spanLabel ?? cable.code}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Figure label="Rollers" value={String(own.length)} />
          <Figure label="Observations" value={String(summary.total)} />
          <Figure label="Success rate" value={summary.successRate === null ? 'Not yet' : `${summary.successRate}%`} />
        </div>
      </FieldCard>

      {own.length > 0 && (
        <RowList label="Record">
          {fieldCan('observation.add') && <ListRow to={FIELD_PATHS.newObservation({ roller: own[0].key })} icon={<Eye className="size-4" strokeWidth={1.5} />} title="Record an observation" detail="Did animals still cross at a roller?" />}
          {fieldCan('inspection.request') && <ListRow to={FIELD_PATHS.newInspection({ roller: own[0].key })} icon={<ClipboardCheck className="size-4" strokeWidth={1.5} />} title="Request an inspection" detail="Ask to check a roller" />}
        </RowList>
      )}

      {own[0] && <PlaceCard place={own[0]} />}

      <FieldCard title="Rollers">
        {own.length ? (
          <ul className="divide-y divide-border">
            {own.map((row) => {
              const open = openInspection(inspections, row.key);
              return (
                <li key={row.key} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                  <span className="font-mono text-foreground">{row.code}</span>
                  <span className="text-right text-muted-foreground">{open ? 'Inspection open' : (latestInspection(inspections, row.key)?.condition ?? 'Not inspected yet')}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No roller on this cable yet.</p>
        )}
      </FieldCard>

      <FieldCard title="Observations">
        {seen.length ? (
          <ul className="space-y-3">
            {seen.map((item) => (
              <li key={item.id} className="border-l-2 border-border pl-3 text-xs">
                <p className="font-semibold text-foreground">
                  {RESULT_LABELS[impactResult([item])]} · {item.turnedBack === undefined ? '' : `${item.turnedBack} turned back, `}{item.animals} got across
                </p>
                <p className="text-muted-foreground">
                  {item.by}
                  {item.role ? ` as ${item.role}` : ''} · {formatAbsoluteMYT(item.observedAt)}
                </p>
                {item.note && <p className="mt-0.5 text-foreground">{item.note}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No observations on this cable yet.</p>
        )}
      </FieldCard>
    </div>
  );
}
