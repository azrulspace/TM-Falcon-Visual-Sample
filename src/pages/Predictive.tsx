import { useEffect } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { InfoTip } from '@/components/common/Bento';
import { AccessDenied } from '@/components/common/AccessDenied';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { buttonVariants } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAppContext } from '@/contexts/AppContext';
import { PREDICTIVE_SITE } from '@/features/predictive/data';
import { buildPredictiveSearchParams, monthLabel, parsePredictiveUrlState, PAST_MONTHS, predictionOf, predictivePath, type PredictiveUrlState } from '@/features/predictive/model';
import { HorizonSwitch } from '@/features/predictive/parts';
import { PredictiveDetail } from '@/features/predictive/PredictiveDetail';
import { NoPrediction } from '@/features/predictive/ThreatPredictivePage';
import { isThreatId, threatById, threatPath, threatsWith } from '@/features/threats/rules';
import type { ThreatId } from '@/features/threats/types';
import { useUiMode } from '@/hooks/useUiMode';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const TODAY = 'today';

/**
 * Predictive: how many fault tickets to expect per threat, and where. The threat is in the route;
 * the horizon, the month it predicts from and the chosen place are in the query.
 */
export default function Predictive() {
  const { threatId } = useParams<{ threatId: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { isTablet } = useUiMode();
  const role = getRoleFromAccountLabel(useAppContext().accountLabel);
  const allowed = threatsWith(role, 'analytics.view');
  const threat = isThreatId(threatId) ? threatById(threatId) : null;

  useEffect(() => {
    document.title = `${threat ? `${threat.name} predictive` : 'Predictive'} - FALCON`;
  }, [threat]);

  if (!allowed.length) return <AccessDenied pageTitle="Predictive" message="You do not have access to the predictions of any threat." />;
  if (!threat) return <Navigate to={predictivePath(allowed[0])} replace />;
  if (!allowed.includes(threat.id)) return <AccessDenied pageTitle="Predictive" message={`You do not have access to the predictions of ${threat.name.toLowerCase()}.`} />;

  const state = parsePredictiveUrlState(params);
  const data = predictionOf(threat.id);
  const change = (next: Partial<PredictiveUrlState>) => setParams(buildPredictiveSearchParams({ ...state, ...next }), { replace: true });

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1920px] flex-col gap-5 pb-8 animate-in fade-in duration-200">
      <header className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <span>Threats</span>
          <ChevronRight className="size-3" />
          <Link to={threatPath(threat.id, 'analysis', 'predictive')} className="rounded transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
            {threat.name}
          </Link>
          <ChevronRight className="size-3" />
          <span className="font-semibold text-foreground">Predictive</span>
        </nav>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Predictive</h1>
          {data && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              How many of TM&apos;s {data.noun} fault tickets to expect at {PREDICTIVE_SITE.name}, and where. Built from TM&apos;s fibre fault tickets in NTT FIBER 2025.xlsx and NTT FIBER 2026.xlsx, and the NEPS cable map.
            </p>
          )}
        </div>
      </header>

      <section aria-label="Prediction settings" className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-1.5 shadow-xs">
        <SegmentedRadio<ThreatId>
          label="Threat"
          className="no-scrollbar max-w-full overflow-x-auto"
          options={allowed.map((id) => ({ value: id, label: threatById(id).name }))}
          value={threat.id}
          onChange={(id) => navigate(predictivePath(id, { horizon: state.horizon, from: state.from, level: state.level }))}
        />
        {data && (
          <>
            <HorizonSwitch value={state.horizon} onChange={(horizon) => change({ horizon })} />
            <span className="flex items-center gap-1">
              <Select items={[{ value: TODAY, label: 'Predict from today\'s data' }, ...PAST_MONTHS.map((month) => ({ value: String(month), label: `Predict from 1 ${monthLabel(month)}` }))]} value={state.from === null ? TODAY : String(state.from)} onValueChange={(value) => change({ from: value === TODAY || value === null ? null : Number(value) })}>
                <SelectTrigger aria-label="Predict from" className={cn('w-56 bg-background', isTablet ? 'h-11 text-sm' : 'h-8 text-xs')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODAY}>Predict from today&apos;s data</SelectItem>
                  {PAST_MONTHS.map((month) => (
                    <SelectItem key={month} value={String(month)}>
                      Predict from 1 {monthLabel(month)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <InfoTip label="predict from">
                <p>To set the prediction beside what really happened, choose a past month. The whole page then shows the prediction as it was made on that day.</p>
              </InfoTip>
            </span>
          </>
        )}
        <Link to={threatPath(threat.id, 'analysis', 'predictive')} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'ml-auto gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
          <ArrowLeft className="size-3.5" />
          Back to {threat.name}
        </Link>
      </section>

      {data ? <PredictiveDetail key={threat.id} data={data} state={state} onChange={change} /> : <NoPrediction threat={threat} />}
    </div>
  );
}
