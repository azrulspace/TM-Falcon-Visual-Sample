import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ChevronRight, ListOrdered, TrendingUp } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';
import { buttonVariants } from '@/components/ui/button';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import type { ThreatDefinition } from '@/features/threats/types';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import type { PredictionData } from './data';
import { backtest, buildPredictiveSearchParams, inPeriod, parsePredictiveUrlState, placeForecasts, predictionOf, predictivePath, siteForecast } from './model';
import { HorizonSwitch, MonthCard, PlaceItem, PredictionFigures } from './parts';

/** Said wherever a threat has no published prediction. */
export function NoPrediction({ threat }: { threat: ThreatDefinition }) {
  return <ThreatEmptyState icon={TrendingUp} title={`No prediction for ${threat.name.toLowerCase()} yet`} message={THREAT_MESSAGES.predictionNotAvailable} />;
}

/** Predictive page of a threat (Analysis): the main figures of the Predictive page, with the way to the rest. */
export function ThreatPredictivePage({ threat, description }: { threat: ThreatDefinition; description: string }) {
  const data = predictionOf(threat.id);
  return data ? (
    <Summary threat={threat} data={data} description={description} />
  ) : (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} />
      <NoPrediction threat={threat} />
    </div>
  );
}

function Summary({ threat, data, description }: { threat: ThreatDefinition; data: PredictionData; description: string }) {
  const { isTablet } = useUiMode();
  const [params, setParams] = useSearchParams();
  const { horizon } = parsePredictiveUrlState(params);
  const site = useMemo(() => siteForecast(data, horizon, null), [data, horizon]);
  const areas = useMemo(() => placeForecasts(data, 'areas', horizon, null), [data, horizon]);
  const tests = useMemo(() => backtest(data), [data]);
  const inside = tests.filter((item) => item.inside).length;
  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        actions={
          <>
            <HorizonSwitch value={horizon} onChange={(next) => setParams(buildPredictiveSearchParams({ horizon: next }), { replace: true })} />
            <Link to={predictivePath(threat.id, { horizon })} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
              Open full prediction
              <ArrowRight className="size-3.5" />
            </Link>
          </>
        }
      />
      <PredictionFigures data={data} site={site} />
      <div className="grid gap-4 xl:grid-cols-12">
        <BentoCard flush title="Where to look first" icon={ListOrdered} description={`Chance of at least one ticket ${inPeriod(horizon, null)}.`} info={<p>The chance of at least one {data.noun} fault ticket {inPeriod(horizon, null)}, highest first. Choose an area to open it on the map of the full prediction.</p>} className="xl:col-span-5">
          <ol className="flex flex-col py-1">
            {areas.map((area, index) => (
              <li key={area.id}>
                <Link to={predictivePath(threat.id, { horizon, place: area.id })} className="group flex items-center gap-2 px-4 py-3 transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary">
                  <PlaceItem place={area} rank={index + 1} top={areas[0].chance} />
                  <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ol>
        </BentoCard>
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-7">
          <MonthCard data={data} from={null} className="flex-1" />
          <BentoCard title="Tested on past months" icon={CheckCircle2} tone="online" description="How often the prediction for the whole site was right. Area figures are an estimate and not tested yet.">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                The real count fell inside the predicted range in <span className="type-24 font-semibold tabular-nums text-foreground">{inside} of {tests.length}</span> months.
              </p>
              <Link to={predictivePath(threat.id, { horizon })} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'gap-1', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
                See the test
                <ChevronRight className="size-3.5" />
              </Link>
            </div>
          </BentoCard>
        </div>
      </div>
    </div>
  );
}
