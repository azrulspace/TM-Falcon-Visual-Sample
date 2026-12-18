import type { ReactNode } from 'react';
import { Archive, Building2, Moon, Rat, Sun, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CONCENTRATION_SIZES, HOLIDAY_CHANGES, THEFT_HOURS, TOP_EXCHANGES, WEATHER_CHANGES, type FindingId } from './findings';
import { HOUR_COUNTS } from './tickets';
import { IntervalPlot } from './charts';

/** The dashed box every figure sits in. */
const Figure = ({ children }: { children: ReactNode }) => <div className="flex flex-col gap-3 rounded-lg border border-dashed border-border-strong p-4 text-xs text-foreground">{children}</div>;
const Step = ({ children }: { children: ReactNode }) => <p className="font-semibold text-foreground">{children}</p>;
const Small = ({ children, className }: { children: ReactNode; className?: string }) => <p className={cn('text-muted-foreground', className)}>{children}</p>;

/** Small squares, the first `on` of them coloured. */
function Squares({ total, on, columns, size = 'size-3', tone = 'bg-primary', off = 'bg-border-strong' }: { total: number; on: number; columns: number; size?: string; tone?: string; off?: string }) {
  return (
    <span aria-hidden="true" className="grid w-fit gap-0.5" style={{ gridTemplateColumns: `repeat(${columns}, max-content)` }}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn('block rounded-sm', size, i < on ? tone : off)} />
      ))}
    </span>
  );
}

function GrowthFigure() {
  return (
    <Figure>
      <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
        <div className="flex flex-col gap-2">
          <Step>1. Jan–Oct 2025: 14,007 fibre tickets</Step>
          <Squares total={100} on={29} columns={10} />
          <p>4,070 animal = 29.1%</p>
        </div>
        <div className="flex flex-col gap-2">
          <Step>2. Jan–Oct 2026: 16,510 (+17.9%)</Step>
          <Squares total={100} on={31} columns={10} size="size-3.5" />
          <Step>5,029 animal = 30.5% (+23.6%)</Step>
        </div>
      </div>
      <Small>each square = 1% of that year's fibre tickets; coloured = animal</Small>
      <Step>3. All tickets grew too, so the animal share barely moved: 29.1% → 30.5%</Step>
    </Figure>
  );
}

const BRANCHES = [
  { value: '40%', text: ['The cable just hit', 'by an animal'], line: 'stroke-primary', width: 5, ink: 'text-link', strong: true },
  { value: '25%', text: ['Same exchange, hit', 'by animals before'], line: 'stroke-status-warning', width: 3, ink: 'text-status-warning', strong: false },
  { value: '20%', text: ['Same exchange, with', 'other faults before'], line: 'stroke-muted-foreground', width: 3, ink: 'text-foreground', strong: false },
] as const;

/** The four cable types, drawn as a line between its two ends. */
const CABLE_TYPES = [
  { name: 'Feeder', note: 'exchange to cabinet', value: '43%', up: true, ends: 'cabinet' },
  { name: 'Overhead', note: 'on poles', value: '44%', up: true, ends: 'poles' },
  { name: 'Junction', note: 'exchange to exchange', value: '28%', up: false, ends: 'exchange' },
  { name: 'Underground', note: 'in the ground', value: '32%', up: false, ends: 'ground' },
] as const;

function CableDrawing({ ends, up }: { ends: (typeof CABLE_TYPES)[number]['ends']; up: boolean }) {
  const line = cn('fill-none', up ? 'stroke-primary' : 'stroke-muted-foreground');
  return (
    <svg viewBox="0 0 112 32" className="h-8 w-28 shrink-0" aria-hidden="true">
      {ends === 'poles' ? (
        <>
          <path d="M10 3v26M102 3v26M2 29h108M5 6h10M97 6h10" className="fill-none stroke-border-strong" strokeWidth="2" />
          <path d="M10 6Q56 20 102 6" className={line} strokeWidth="3" />
        </>
      ) : ends === 'ground' ? (
        <>
          <path d="M2 8h108M12 8l-3-5M12 8l3-5M34 8l-3-5M34 8l3-5M56 8l-3-5M56 8l3-5M78 8l-3-5M78 8l3-5M100 8l-3-5M100 8l3-5" className="fill-none stroke-border-strong" strokeWidth="1.5" />
          <rect x="2" y="8" width="108" height="22" className="fill-muted" />
          <path d="M6 20h100" className={line} strokeWidth="3" />
        </>
      ) : (
        <>
          <path d="M24 16h66" className={line} strokeWidth="3" />
          <rect x="2" y="5" width="22" height="22" rx="3" className="fill-border-strong" />
          <path d="M10 12v5M16 12v5" className="stroke-card" strokeWidth="2" />
          <rect x={ends === 'exchange' ? 88 : 94} y="5" width={ends === 'exchange' ? 22 : 14} height="22" rx="3" className="fill-border-strong" />
          <path d={ends === 'exchange' ? 'M96 12v5M102 12v5' : 'M98 10h6'} className="stroke-card" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

function RepeatFigure() {
  return (
    <Figure>
      <Step>Chance of another animal fault within 90 days</Step>
      <div className="grid grid-cols-[4rem_minmax(5rem,1fr)_auto] items-center">
        <div className="flex flex-col items-center gap-1.5">
          <span className="flex size-14 items-center justify-center rounded-md bg-muted">
            <Building2 className="size-8 text-muted-foreground" strokeWidth={1.5} />
          </span>
          <Small>Exchange</Small>
        </div>
        <div className="relative h-36" aria-hidden="true">
          <svg viewBox="0 0 100 144" preserveAspectRatio="none" className="absolute inset-0 size-full">
            {['M0 72C45 72 45 24 100 24', 'M0 72H100', 'M0 72C45 72 45 120 100 120'].map((path, i) => (
              <path key={path} d={path} className={cn('fill-none', BRANCHES[i].line)} strokeWidth={BRANCHES[i].width} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          <Rat className="absolute left-[60%] top-1.5 size-6 text-link" strokeWidth={1.5} />
          <Rat className="absolute left-[60%] top-12 size-5 text-status-warning" strokeWidth={1.5} />
          <X className="absolute left-[60%] top-[102px] size-4 text-foreground" />
        </div>
        <ul className="flex h-36 flex-col">
          {BRANCHES.map((branch) => (
            <li key={branch.value} className="flex h-12 items-center gap-3">
              <span className="flex h-8 w-6 items-center justify-center rounded-sm bg-muted">
                <Archive className="size-4 text-muted-foreground" strokeWidth={1.5} />
              </span>
              <span className={cn('w-14 text-2xl font-semibold tabular-nums', branch.ink)}>{branch.value}</span>
              <span className={branch.strong ? 'font-semibold text-foreground' : 'text-muted-foreground'}>
                {branch.text[0]}
                <br />
                {branch.text[1]}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <Step>The cable just hit, by type</Step>
        <Small>▲▼ against 40% for all cables</Small>
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {CABLE_TYPES.map((type) => (
          <li key={type.name} className="flex flex-col gap-1.5">
            <span className="flex items-center gap-3">
              <CableDrawing ends={type.ends} up={type.up} />
              <span className={cn('text-2xl font-semibold tabular-nums', type.up ? 'text-link' : 'text-foreground')}>{type.value}</span>
              <span className="whitespace-nowrap text-foreground">{type.up ? '▲ above' : '▼ below'}</span>
            </span>
            <span>
              <span className={cn('text-foreground', type.up && 'font-semibold')}>{type.name}</span> {type.note}
            </span>
          </li>
        ))}
      </ul>
    </Figure>
  );
}

/** Two bars joined by a band, to show how a small part holds a large share. */
function ShareFlow({ from, to }: { from: number; to: number }) {
  return (
    <span aria-hidden="true" className="flex flex-col">
      <span className="block h-3 overflow-hidden rounded-sm bg-muted">
        <span className="block h-full bg-primary" style={{ width: `${from}%` }} />
      </span>
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="h-5 w-full">
        <path d={`M0 0H${from}L${to} 10H0Z`} className="fill-primary opacity-30" />
      </svg>
      <span className="block h-3 overflow-hidden rounded-sm bg-muted">
        <span className="block h-full bg-primary" style={{ width: `${to}%` }} />
      </span>
    </span>
  );
}

/** One bar per exchange, as a single path. */
const barsPath = (sizes: readonly number[], offset: number) => sizes.map((size, i) => `M${offset + i} 246V${246 - size}h1V246Z`).join('');

function ConcentrationFigure() {
  return (
    <Figure>
      <Step>1. The 649 exchanges, from most animal tickets to fewest (one bar each)</Step>
      <div className="relative">
        <svg viewBox={`0 0 ${CONCENTRATION_SIZES.length} 246`} preserveAspectRatio="none" className="h-24 w-full border-b border-border" role="img" aria-label="Animal tickets per exchange, most first">
          <path d={barsPath(CONCENTRATION_SIZES.slice(0, TOP_EXCHANGES), 0)} className="fill-primary" />
          <path d={barsPath(CONCENTRATION_SIZES.slice(TOP_EXCHANGES), TOP_EXCHANGES)} className="fill-border-strong" />
        </svg>
        <Small className="absolute left-[12%] top-1">← the top 65; the first had 246 tickets</Small>
        <Small className="absolute bottom-3 right-0">a long tail: the middle exchange had 8</Small>
      </div>
      <div className="flex flex-col gap-1.5">
        <Step>2. Those 65 are 10% of the exchanges but have 46% of the tickets</Step>
        <p>Exchanges: 65 of 649</p>
        <ShareFlow from={10} to={46} />
        <Step>Animal tickets: 4,614 of 10,103 (46%); half come from just 78 exchanges</Step>
      </div>
      <div className="flex flex-col gap-1.5">
        <Step>3. Single network elements look the same</Step>
        <p>Elements hit more than once: 1,968 of 4,570 (43%)</p>
        <ShareFlow from={43} to={74} />
        <Step>Their animal tickets: 7,501 of 10,103 (74%)</Step>
      </div>
      <Small>445 elements hit five times or more have 35% of all animal tickets on their own</Small>
    </Figure>
  );
}

const MAX_HOUR = Math.max(...HOUR_COUNTS);
const MIN_HOUR = Math.min(...HOUR_COUNTS);

/** One cell per hour, brighter for more faults. `outline` frames the hours the finding is about. */
function HourRow({ label, levels, tone, outline, strong }: { label: string; levels: readonly number[]; tone: string; outline: [from: number, to: number]; strong?: boolean }) {
  return (
    <>
      <span className={cn('text-right', strong ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{label}</span>
      <span aria-hidden="true" className="relative flex h-7 gap-px">
        {levels.map((level, hour) => (
          <span key={hour} className={cn('h-full flex-1 rounded-sm', tone)} style={{ opacity: level }} />
        ))}
        <span className={cn('absolute -inset-y-0.5 rounded-md ring-2', strong ? 'ring-primary' : 'ring-foreground')} style={{ left: `${(outline[0] / 24) * 100}%`, right: `${100 - (outline[1] / 24) * 100}%` }} />
      </span>
    </>
  );
}

function DaylightFigure() {
  return (
    <Figure>
      <Step>1. Watch a day pass; brighter = more faults start in that hour</Step>
      <div className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
        <span />
        <span aria-hidden="true" className="relative flex h-5 overflow-hidden rounded-sm bg-muted">
          <span className="absolute inset-y-0 left-1/4 right-1/4 flex items-center justify-center bg-status-warning-tint">
            <Sun className="size-3.5 text-status-warning" />
          </span>
          <Moon className="absolute right-1 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        </span>
        <HourRow label="Animal" levels={HOUR_COUNTS.map((value) => 0.25 + (0.75 * (value - MIN_HOUR)) / (MAX_HOUR - MIN_HOUR))} tone="bg-primary" outline={[6, 18]} strong />
        <HourRow label="Theft" levels={THEFT_HOURS} tone="bg-foreground" outline={[0, 6]} />
        <span />
        <span className="flex justify-between text-muted-foreground">
          {['00:00', '06:00', '12:00', '18:00', '00:00'].map((hour, i) => (
            <span key={i}>{hour}</span>
          ))}
        </span>
      </div>
      <Step>2. 71% of animal faults start in daylight</Step>
      <p>3. Midnight to 06:00: 32% of theft faults, only 11% of animal ones</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Small>each row scaled to its own busiest hour; alarm start time, local</Small>
        <span className="flex items-center gap-1.5 text-muted-foreground">
          fewer
          <span aria-hidden="true" className="flex gap-0.5">
            {[0.25, 0.45, 0.65, 0.85, 1].map((level) => (
              <span key={level} className="size-3 rounded-sm bg-primary" style={{ opacity: level }} />
            ))}
          </span>
          more
        </span>
      </div>
    </Figure>
  );
}

/** Medians on one time line: the dot is when half of the faults are back in service. */
function RestoreLines({ rows }: { rows: ReadonlyArray<{ label: string; hours: number; note: string; strong?: boolean }> }) {
  const max = Math.max(...rows.map((row) => row.hours));
  return (
    <ul className="flex flex-col gap-1">
      {rows.map((row) => (
        <li key={row.label} className={cn('grid h-8 grid-cols-[6rem_minmax(0,1fr)] items-center gap-3', row.strong && 'font-semibold')}>
          <span>{row.label}</span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="flex items-center" style={{ width: `${(row.hours / max) * 60}%` }}>
              <span className={cn('h-1 flex-1 rounded-full', row.strong ? 'bg-primary' : 'bg-icon-default')} />
              <span className={cn('-ml-1 size-3.5 rounded-full', row.strong ? 'bg-primary' : 'bg-icon-default')} />
            </span>
            <span className="whitespace-nowrap">{row.note}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function RestoreFigure() {
  return (
    <Figure>
      <div>
        <Step>1. The alarm goes off and the clock starts</Step>
        <p>2. The dot is the middle fault: half are back in service by then</p>
      </div>
      <RestoreLines
        rows={[
          { label: 'Animal', hours: 5.9, note: '5.9 h', strong: true },
          { label: 'Theft', hours: 7.9, note: '7.9 h' },
          { label: 'Construction', hours: 9.5, note: '9.5 h' },
        ]}
      />
      <Step>3. But there are 10,103 of them: 30% of fibre tickets</Step>
      <span aria-hidden="true" className="block h-3 overflow-hidden rounded-sm bg-muted">
        <span className="block h-full w-[28%] bg-primary" />
      </span>
      <p>so they add up to 28% of all outage hours</p>
    </Figure>
  );
}

function RuralFigure() {
  return (
    <Figure>
      <div>
        <Step>1. The alarm goes off and the clock starts</Step>
        <p>2. The dot is the middle fault: half are back in service by then</p>
      </div>
      <RestoreLines
        rows={[
          { label: 'Urban', hours: 5.0, note: '5.0 h · 8% over a day' },
          { label: 'Suburban', hours: 5.9, note: '5.9 h · 12% over a day' },
          { label: 'Rural', hours: 8.5, note: '8.5 h · 14% over a day', strong: true },
        ]}
      />
      <Step>3. Rural faults are the slowest, and the most likely to take over a day</Step>
    </Figure>
  );
}

function WeatherFigure() {
  return (
    <>
      <Figure>
        <Step>1. Compare days at the same exchange, in the same month</Step>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Step>2. Dry day</Step>
            <span className="flex h-7 w-[158px] items-center justify-center" aria-hidden="true">
              <span className="size-6 rounded-full bg-status-warning" />
            </span>
            <Squares total={20} on={20} columns={10} size="size-3.5" tone="bg-icon-default" />
            <p>20 animal faults</p>
          </div>
          <div className="flex flex-col gap-2">
            <Step>Day with 30 mm+ of rain</Step>
            <svg viewBox="0 0 158 28" className="h-7 w-[158px]" aria-hidden="true">
              <path d={[0, 1, 2, 3, 4, 5].map((i) => `M${14 + i * 26} 8v10m5 -10v10m5 -10v10`).join('')} className="fill-none stroke-primary" strokeWidth="1.5" />
            </svg>
            <Squares total={20} on={20} columns={10} size="size-3.5" />
            <p>about 20 animal faults (2% more)</p>
          </div>
        </div>
        <div>
          <Step>3. About the same: rain makes no clear difference</Step>
          <Small>95% interval from 9% fewer to 14% more: it includes no change, so the gap could be chance</Small>
        </div>
      </Figure>
      <IntervalPlot rows={WEATHER_CHANGES} caption="Change in animal faults on rainy days against dry days, and on windy days against calm ones, with 95% intervals" />
    </>
  );
}

const HOLIDAY_ROWS = [
  { label: 'Construction', on: 11, note: '11 (43% fewer)', tone: 'bg-primary', strong: true },
  { label: 'Unknown cause', on: 14, note: '14 (28% fewer)', tone: 'bg-icon-default', strong: false },
  { label: 'Animal', on: 18, note: '18 (10% fewer)', tone: 'bg-icon-default', strong: false },
] as const;

function HolidaysFigure() {
  return (
    <>
      <Figure>
        <div>
          <Step>1. An ordinary working day: 20 faults of each kind</Step>
          <p>2. A public holiday at the same exchange</p>
        </div>
        <ul className="flex flex-col gap-2.5">
          {HOLIDAY_ROWS.map((row) => (
            <li key={row.label} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', row.strong && 'font-semibold')}>
              <span className="w-24">{row.label}</span>
              <Squares total={20} on={row.on} columns={20} tone={row.tone} off="bg-muted" />
              <span className="whitespace-nowrap">{row.note}</span>
            </li>
          ))}
        </ul>
        <div>
          <Step>3. Construction faults nearly halve; animal faults barely move</Step>
          <Small>Unknown-cause faults fall almost as much as construction, so many are likely digging or vehicle damage</Small>
        </div>
      </Figure>
      <IntervalPlot rows={HOLIDAY_CHANGES} caption="Change in faults against an ordinary working day, with 95% intervals" />
    </>
  );
}

const FIGURES: Record<FindingId, () => ReactNode> = {
  growth: GrowthFigure,
  repeat: RepeatFigure,
  concentration: ConcentrationFigure,
  daylight: DaylightFigure,
  restore: RestoreFigure,
  rural: RuralFigure,
  weather: WeatherFigure,
  holidays: HolidaysFigure,
};

/** The drawing of one finding. */
export function FindingFigure({ id }: { id: FindingId }) {
  const Drawing = FIGURES[id];
  return <Drawing />;
}
