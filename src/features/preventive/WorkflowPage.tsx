import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarDays, Info, Plus, Users } from 'lucide-react';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/contexts/ToastContext';
import type { FalconEvent } from '@/data/events';
import { useUiMode } from '@/hooks/useUiMode';
import { formatEventDate, getServerNow } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat, threatPath, workflowNeedsEvent } from '@/features/threats/rules';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import type { ThreatDefinition } from '@/features/threats/types';
import { PREVENTIVE_CFG, WORK_KINDS } from './config';
import { PreventiveError } from './localAdapter';
import { moveStage, todayMyt, validateWorkflow } from './rules';
import { StageBadge } from './StageBadge';
import { preventiveApi } from './store';
import type { WorkflowItem, WorkKind } from './types';
import { rollerName } from '@/features/deterrent/rules';
import { useRollers } from '@/features/deterrent/store';

/** Teams that take preventive work (from the case assignees, without personal names). */
export const WORKFLOW_TEAMS = ['Field Team', 'Field Team Alpha', 'Field Team Beta'];

const dateText = (value: string) => formatEventDate(`${value}T09:00:00+08:00`).split(',').slice(0, 2).join(',');

/**
 * Workflow (Preventive): preventive work started from events (Event to workflow), on a board from
 * To do to Done. A card keeps its event, so the work can always be traced back to what was seen.
 */
export function WorkflowPage({ threat, items, events, role, description, byKind = false }: { threat: ThreatDefinition; items: WorkflowItem[]; events: FalconEvent[]; role: UserRole; description: string; /** Sorts the work into site inspections, maintenance and replacement. */ byKind?: boolean }) {
  const { addToast } = useToast();
  const { isTablet } = useUiMode();
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-2.5 text-xs';
  const iconSize = isTablet ? 'size-4' : 'size-3.5';
  const [params, setParams] = useSearchParams();
  const fromEvent = params.get('event');
  const newKind = WORK_KINDS.find((item) => item.value === params.get('new'))?.value;
  const [open, setOpen] = useState(Boolean(fromEvent || newKind));
  const kind = byKind ? WORK_KINDS.find((item) => item.value === params.get('kind'))?.value : undefined;
  const rollers = useRollers();
  const visible = kind ? items.filter((item) => (item.kind ?? 'other') === kind) : items;
  const [busy, setBusy] = useState<string | null>(null);
  const canManage = canThreat(role, threat.id, 'preventive.manage');
  const eventById = useMemo(() => new Map(events.map((event) => [event.id, event])), [events]);
  const today = todayMyt(getServerNow());

  const move = async (item: WorkflowItem, direction: 1 | -1) => {
    setBusy(item.id);
    try {
      const next = await preventiveApi.moveWorkflowItem(item.id, direction);
      addToast('success', `${next.id} moved to ${next.stage}.`);
    } catch (caught) {
      addToast('error', caught instanceof PreventiveError ? caught.message : 'Could not move the item. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const addButton = (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex">
            <Button size="sm" disabled={!canManage} onClick={() => setOpen(true)} className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
              <Plus className={iconSize} />
              {byKind ? 'New work' : 'Start workflow'}
            </Button>
          </span>
        }
      />
      {!canManage && <TooltipContent className="text-xs">Your role cannot start preventive work.</TooltipContent>}
    </Tooltip>
  );

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta={`${items.filter((item) => item.stage !== 'Done').length} open, ${items.filter((item) => item.stage === 'Done').length} done.${workflowNeedsEvent(threat.id) ? ' You can also start one from the menu of an event.' : ''}`}
        actions={addButton}
      />

      {byKind && (
        <div role="group" aria-label="Kind of work" className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-0.5 no-scrollbar">
          {[{ value: undefined, label: 'All work' }, ...WORK_KINDS].map((item) => (
            <button
              key={item.label}
              type="button"
              aria-pressed={kind === item.value}
              onClick={() => {
                const next = new URLSearchParams(params);
                if (item.value) next.set('kind', item.value);
                else next.delete('kind');
                setParams(next, { replace: true });
              }}
              className={cn(
                'flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                isTablet ? 'h-11 px-4 text-sm' : 'h-7 px-2.5 text-xs',
                kind === item.value ? 'bg-card font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
              <span className="font-mono tabular-nums text-muted-foreground">{item.value ? items.filter((entry) => (entry.kind ?? 'other') === item.value).length : items.length}</span>
            </button>
          ))}
        </div>
      )}

      {!items.length ? (
        <ThreatEmptyState title="No preventive work" message={THREAT_MESSAGES.noWorkflow} action={addButton} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {PREVENTIVE_CFG.workflowStages.map((stage) => {
            const column = visible.filter((item) => item.stage === stage).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
            return (
              <section key={stage} aria-label={stage} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-muted p-3">
                <header className="flex h-6 items-center gap-2 px-1">
                  <StageBadge stage={stage} />
                  <span className="rounded-full bg-card px-1.5 font-mono text-xs tabular-nums text-muted-foreground">{column.length}</span>
                </header>
                {column.length === 0 && <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">Nothing here.</p>}
                {column.map((item) => {
                  const event = item.sourceEventId ? eventById.get(item.sourceEventId) : undefined;
                  const overdue = item.stage !== 'Done' && item.dueDate < today;
                  return (
                    <article key={item.id} className="flex flex-col gap-2.5 rounded-lg border border-border bg-card p-3 shadow-xs">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-foreground">{item.title}</p>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">{item.id}</span>
                      </div>
                      {byKind && (
                        <span className="w-fit rounded-[6px] border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                          {WORK_KINDS.find((entry) => entry.value === (item.kind ?? 'other'))!.label}
                        </span>
                      )}
                      {item.rollerKey && rollers.some((row) => row.key === item.rollerKey) && (
                        <Link to={threatPath(threat.id, 'deterrent', 'inventory')} className="truncate text-xs text-link hover:underline">
                          {rollerName(rollers.find((row) => row.key === item.rollerKey)!)}
                        </Link>
                      )}
                      {item.sourceEventId && (
                        <Link to={`/events/${event?.uuid ?? item.sourceEventId}`} className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-muted px-2 py-1.5 text-xs transition-colors hover:border-border-strong">
                          <span className="shrink-0 font-mono font-semibold text-link">{item.sourceEventId}</span>
                          <span className="min-w-0 truncate text-muted-foreground">{event?.type ?? 'Event'}</span>
                        </Link>
                      )}
                      {item.note && <p className="text-xs text-muted-foreground">{item.note}</p>}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Users className="size-3.5" strokeWidth={1.5} />
                          {item.assignee}
                        </span>
                        <span className={cn('flex items-center gap-1', overdue && 'font-semibold text-status-offline')}>
                          <CalendarDays className="size-3.5" strokeWidth={1.5} />
                          {overdue ? 'Overdue, ' : 'Due '}
                          {dateText(item.dueDate)}
                        </span>
                      </div>
                      {canManage && (
                        <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                          {/* Only the moves that exist are shown: no Back in To do, no forward in Done. */}
                          {moveStage(item.stage, -1) ? (
                            <Button variant="ghost" size="sm" disabled={busy === item.id} onClick={() => void move(item, -1)} className={cn('gap-1 text-muted-foreground', control)} aria-label={`Move ${item.id} back to ${moveStage(item.stage, -1)}`}>
                              <ArrowLeft className={iconSize} />
                              {moveStage(item.stage, -1)}
                            </Button>
                          ) : (
                            <span />
                          )}
                          {moveStage(item.stage, 1) && (
                            <Button variant="outline" size="sm" disabled={busy === item.id} onClick={() => void move(item, 1)} className={cn('gap-1 font-medium', control)} aria-label={`Move ${item.id} to ${moveStage(item.stage, 1)}`}>
                              {moveStage(item.stage, 1)}
                              <ArrowRight className={iconSize} />
                            </Button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}

      <NewWorkflowDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next && (fromEvent || newKind)) {
            const nextParams = new URLSearchParams(params);
            ['event', 'new', 'roller'].forEach((key) => nextParams.delete(key));
            setParams(nextParams, { replace: true });
          }
        }}
        threat={threat}
        events={events}
        items={items}
        sourceEventId={fromEvent}
        byKind={byKind}
        initialKind={newKind}
        initialRoller={params.get('roller')}
        rollers={rollers}
      />
    </div>
  );
}

/** Start preventive work, from an event when there is one (Event to workflow). */
function NewWorkflowDialog({
  open,
  onOpenChange,
  threat,
  events,
  items,
  sourceEventId,
  byKind,
  initialKind,
  initialRoller,
  rollers,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  threat: ThreatDefinition;
  events: FalconEvent[];
  items: WorkflowItem[];
  sourceEventId: string | null;
  byKind: boolean;
  initialKind?: WorkKind;
  initialRoller: string | null;
  rollers: ReturnType<typeof useRollers>;
}) {
  const { addToast } = useToast();
  const [kind, setKind] = useState<WorkKind>('inspection');
  const [rollerKey, setRollerKey] = useState('');
  const [title, setTitle] = useState('');
  const [eventId, setEventId] = useState('');
  const [assignee, setAssignee] = useState(WORKFLOW_TEAMS[0]);
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const event = events.find((item) => item.id === sourceEventId);
    const roller = rollers.find((row) => row.key === initialRoller);
    const startKind = initialKind ?? 'inspection';
    setKind(startKind);
    setRollerKey(roller?.key ?? '');
    setTitle(event ? `Follow up ${event.type.toLowerCase()}` : roller ? `${startKind === 'replacement' ? 'Replace' : 'Maintain'} the rollers on ${roller.cableCode}` : '');
    setEventId(event?.id ?? '');
    setAssignee(WORKFLOW_TEAMS[0]);
    setDueDate(todayMyt(new Date(getServerNow().getTime() + 3 * 86_400_000)));
    setNote('');
    setSubmitted(false);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const input = { threatId: threat.id, title, sourceEventId: eventId || null, assignee, dueDate, note, ...(byKind ? { kind, rollerKey: rollerKey || null } : {}) };
  const errors = validateWorkflow(input);
  const options = useMemo(() => {
    const list = events.slice(0, 40);
    const chosen = events.find((item) => item.id === sourceEventId);
    return chosen && !list.includes(chosen) ? [chosen, ...list] : list;
  }, [events, sourceEventId]);

  // Event to workflow: the event comes first and is required; otherwise it is an optional link.
  const needsEvent = workflowNeedsEvent(threat.id);
  const chooseEvent = (id: string) => {
    const previous = events.find((item) => item.id === eventId);
    const next = events.find((item) => item.id === id);
    // Keep a typed title; replace only an empty one or the one suggested from the previous event.
    if (next && (!title.trim() || (previous && title === `Follow up ${previous.type.toLowerCase()}`))) setTitle(`Follow up ${next.type.toLowerCase()}`);
    setEventId(id);
  };
  const eventField = (
    <SelectInput
      label={needsEvent ? 'Event' : 'From event (optional)'}
      value={eventId}
      onChange={chooseEvent}
      error={submitted ? errors.sourceEventId : undefined}
      options={[{ value: '', label: needsEvent ? 'Choose an event' : 'No event' }, ...options.map((event) => ({ value: event.id, label: `${event.id} · ${event.type}` }))]}
    />
  );

  // Work already started from the chosen event, so a second item is a choice, not an accident.
  const existing = eventId ? items.filter((item) => item.sourceEventId === eventId && item.stage !== 'Done') : [];

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    setError(null);
    try {
      const item = await preventiveApi.createWorkflowItem(input);
      addToast('success', `${byKind ? 'Created' : 'Started'} ${item.id}.`);
      onOpenChange(false);
    } catch (caught) {
      setError(caught instanceof PreventiveError ? caught.message : 'Could not start the work. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-lg">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-sm font-semibold text-foreground">{byKind ? 'New preventive work' : 'Start workflow'}</DialogTitle>
          <DialogDescription className="text-xs">
            {workflowNeedsEvent(threat.id) ? `Preventive work for ${threat.name.toLowerCase()}, started from an event. It starts in To do.` : `Preventive work for ${threat.name.toLowerCase()}. It starts in To do.`}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 text-xs">
          {error && (
            <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
              {error}
            </p>
          )}
          {byKind && (
            <div className="grid grid-cols-2 gap-3">
              <SelectInput label="Kind of work" value={kind} onChange={(value) => setKind(value as WorkKind)} options={WORK_KINDS.map((item) => ({ value: item.value, label: item.label }))} />
              <SelectInput label="Roller (optional)" value={rollerKey} onChange={setRollerKey} options={[{ value: '', label: 'No roller' }, ...rollers.map((row) => ({ value: row.key, label: rollerName(row) }))]} />
            </div>
          )}
          {needsEvent && eventField}
          {needsEvent && existing.length > 0 && <ExistingWorkNote eventId={eventId} items={existing} />}
          <TextField label="What needs to be done" value={title} onChange={setTitle} error={submitted ? errors.title : undefined} counter={`${title.length} / ${PREVENTIVE_CFG.titleMaxLength}`} />
          {!needsEvent && eventField}
          {!needsEvent && existing.length > 0 && <ExistingWorkNote eventId={eventId} items={existing} />}
          <div className="grid grid-cols-2 gap-3">
            <SelectInput label="Team" value={assignee} onChange={setAssignee} error={submitted ? errors.assignee : undefined} options={WORKFLOW_TEAMS.map((team) => ({ value: team, label: team }))} />
            <TextField label="Due date" type="date" value={dueDate} onChange={setDueDate} />
          </div>
          <TextAreaField label="Note (optional)" value={note} onChange={setNote} rows={2} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="h-9 px-3.5 text-xs">
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={saving} className="h-9 px-4 text-xs font-semibold">
            {saving ? 'Saving...' : byKind ? 'Create work' : 'Start workflow'}
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}

/** Says which open work an event already has, before a second item is started from it. */
function ExistingWorkNote({ eventId, items }: { eventId: string; items: WorkflowItem[] }) {
  return (
    <p role="status" className="flex items-start gap-2 rounded-lg border border-status-info-border bg-status-info-tint px-3 py-2 text-xs text-status-info">
      <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.5} />
      <span>
        <span className="font-mono">{eventId}</span> already has open work: {items.map((item) => `${item.id} (${item.stage})`).join(', ')}. Starting another adds a second item.
      </span>
    </p>
  );
}
