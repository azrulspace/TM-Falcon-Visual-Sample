import React, { useState, useEffect } from 'react';
import { FlaskConical, RotateCcw } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/contexts/ToastContext';
import {
  EVENT_RISK_PREVIEW_CHANGED_EVENT,
  getEventRiskPreviewSession,
  isEventRiskPreviewAllowed,
  resetEventRiskPreviewSession,
  setEventRiskPreviewSession,
  type EventRiskDataScenario,
  type EventRiskHistoryBehavior,
  type EventRiskPreviewSession,
  type EventRiskSaveBehavior,
} from '@/preview/eventRisk/eventRiskPreviewConfig';
import { cn } from '@/lib/utils';

export interface EventRiskPreviewLabSheetProps {
  onApplyScenario?: (scenario: EventRiskDataScenario) => void;
  onResetPreview?: () => void;
}

const DATA_SCENARIOS: Array<{ id: EventRiskDataScenario; label: string; description: string }> = [
  { id: 'ai_only', label: 'AI result only', description: 'Baseline staging AI risk assessment' },
  { id: 'adjusted', label: 'Adjusted by user', description: 'User override active, AI kept below' },
  {
    id: 'adjusted_reassessed',
    label: 'Adjusted then AI reassessed',
    description: 'Newer High 70% AI result not applied',
  },
  { id: 'restored', label: 'Restored', description: 'Full 4-type history after restoring AI' },
  { id: 'ai_pending', label: 'AI pending', description: 'Analysis in progress skeleton' },
  { id: 'ai_failed', label: 'AI failed', description: 'Model failure notice (no fake retry)' },
  { id: 'no_ai', label: 'No AI result', description: 'Event without AI assessment' },
  { id: 'linked_case_open', label: 'Linked case present', description: 'Open case CAS-0007 linked' },
  { id: 'linked_case_closed', label: 'Linked case closed', description: 'Closed case CAS-0004 linked' },
];

const SAVE_BEHAVIORS: Array<{ id: EventRiskSaveBehavior; label: string }> = [
  { id: 'succeeds', label: 'Save succeeds' },
  { id: 'fails', label: 'Save fails' },
  { id: 'conflict', label: 'Conflict' },
  { id: 'no_permission_save', label: 'Permission lost at save' },
];

const HISTORY_BEHAVIORS: Array<{ id: EventRiskHistoryBehavior; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'empty', label: 'Empty history' },
  { id: 'loading', label: 'Loading skeleton' },
  { id: 'error', label: 'Load error + Retry' },
];

export const EventRiskPreviewLabSheet: React.FC<EventRiskPreviewLabSheetProps> = ({
  onApplyScenario,
  onResetPreview,
}) => {
  const { addToast } = useToast();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<EventRiskPreviewSession>(getEventRiskPreviewSession);

  useEffect(() => {
    const sync = () => setSession(getEventRiskPreviewSession());
    window.addEventListener(EVENT_RISK_PREVIEW_CHANGED_EVENT, sync);
    return () => window.removeEventListener(EVENT_RISK_PREVIEW_CHANGED_EVENT, sync);
  }, []);

  if (!isEventRiskPreviewAllowed()) {
    return null;
  }

  const update = (partial: Partial<EventRiskPreviewSession>) => {
    const next = setEventRiskPreviewSession(partial);
    setSession(next);
  };

  const handleSelectScenario = (scenario: EventRiskDataScenario) => {
    const next = setEventRiskPreviewSession({
      enabled: true,
      dataScenario: scenario,
      historyBehavior: 'normal',
    });
    setSession(next);
    onApplyScenario?.(scenario);
  };

  const handleReset = () => {
    const next = resetEventRiskPreviewSession(true);
    setSession(next);
    onResetPreview?.();
    addToast('info', 'Preview session cleared.');
  };

  return (
    <>
      {/* Floating Preview Lab Trigger (flag-only, matches Live View PreviewLabSheet) */}
      <div className="fixed bottom-4 right-4 z-40">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          data-testid="event-risk-preview-lab-trigger"
          className="h-9 px-3 text-xs font-medium gap-1.5 border-border bg-card hover:bg-muted text-foreground cursor-pointer"
          aria-label="Open Preview Lab"
        >
          <FlaskConical className="size-4 text-primary stroke-[1.5]" />
          <span>Preview Lab</span>
          {session.enabled && (
            <span className="h-4 px-1.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[10px] font-semibold inline-flex items-center">
              ON
            </span>
          )}
        </Button>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          data-testid="event-risk-preview-lab-sheet"
          className="w-full sm:max-w-[420px] p-0 flex flex-col bg-card border-border"
        >
          <SheetHeader className="p-4 border-b border-border text-left">
            <div className="flex items-center gap-2">
              <FlaskConical className="size-4 text-primary shrink-0 stroke-[1.5]" />
              <SheetTitle className="text-sm font-semibold text-foreground">Preview Lab</SheetTitle>
              <span className="h-5 px-1.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[11px] font-medium inline-flex items-center">
                Preview data
              </span>
            </div>
            <SheetDescription className="text-xs text-muted-foreground">
              Switch Event risk scenarios and adapter responses in session storage without backend endpoints.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5 text-xs font-sans">
            {/* Master Preview Adapter Toggle */}
            <div className="p-3 rounded-lg bg-muted border border-border flex items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="font-semibold text-foreground">Enable preview adapter</span>
                <span className="text-muted-foreground">
                  Enables Adjust, Confirm, Save, History & Restore in session storage.
                </span>
              </div>
              <Switch
                checked={session.enabled}
                onCheckedChange={(checked) => update({ enabled: checked })}
                aria-label="Enable event risk preview adapter"
                data-testid="preview-lab-enable-switch"
              />
            </div>

            {/* Section: Event risk scenarios */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-foreground">Event risk</span>
              <div className="grid grid-cols-1 gap-1.5">
                {DATA_SCENARIOS.map((sc) => {
                  const active = session.enabled && session.dataScenario === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => handleSelectScenario(sc.id)}
                      data-testid={`preview-scenario-${sc.id}`}
                      className={cn(
                        'w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer flex flex-col gap-0.5',
                        active
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-card hover:bg-muted text-foreground'
                      )}
                    >
                      <span className="font-medium text-xs">{sc.label}</span>
                      <span className="text-xs text-muted-foreground">{sc.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section: Save behavior */}
            <div className="flex flex-col gap-2 pt-3 border-t border-border">
              <span className="text-xs font-semibold text-foreground">Save response</span>
              <div className="grid grid-cols-2 gap-1.5">
                {SAVE_BEHAVIORS.map((b) => {
                  const active = session.saveBehavior === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => update({ enabled: true, saveBehavior: b.id })}
                      data-testid={`preview-save-${b.id}`}
                      className={cn(
                        'h-9 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors',
                        active
                          ? 'border-primary bg-primary/10 text-foreground font-semibold'
                          : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section: Role & Network Toggles */}
            <div className="flex flex-col gap-2.5 pt-3 border-t border-border">
              <div className="p-3 rounded-lg bg-muted border border-border flex items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium text-foreground">No permission (read-only)</span>
                  <span className="text-muted-foreground">Hides Adjust button for Viewer role</span>
                </div>
                <Switch
                  checked={session.noPermissionRole}
                  onCheckedChange={(checked) =>
                    update({ enabled: true, noPermissionRole: checked })
                  }
                  aria-label="Simulate read-only role"
                  data-testid="preview-no-permission-switch"
                />
              </div>

              <div className="p-3 rounded-lg bg-muted border border-border flex items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium text-foreground">Slow network</span>
                  <span className="text-muted-foreground">Adds 1.4s save delay to inspect spinner</span>
                </div>
                <Switch
                  checked={session.slowNetwork}
                  onCheckedChange={(checked) => update({ enabled: true, slowNetwork: checked })}
                  aria-label="Simulate slow network"
                  data-testid="preview-slow-network-switch"
                />
              </div>
            </div>

            {/* Section: History Sheet States */}
            <div className="flex flex-col gap-2 pt-3 border-t border-border">
              <span className="text-xs font-semibold text-foreground">History Sheet state</span>
              <div className="grid grid-cols-2 gap-1.5">
                {HISTORY_BEHAVIORS.map((h) => {
                  const active = session.historyBehavior === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => update({ enabled: true, historyBehavior: h.id })}
                      data-testid={`preview-history-${h.id}`}
                      className={cn(
                        'h-9 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors',
                        active
                          ? 'border-primary bg-primary/10 text-foreground font-semibold'
                          : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {h.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <SheetFooter className="p-4 border-t border-border flex-row items-center justify-between gap-2 bg-card">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReset}
              data-testid="preview-lab-reset-btn"
              className="h-9 px-3 text-xs gap-1.5 border-border hover:bg-muted text-foreground cursor-pointer"
            >
              <RotateCcw className="size-3.5 stroke-[1.5]" />
              <span>Reset preview</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setOpen(false)}
              className="h-9 px-3.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold cursor-pointer"
            >
              Done
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
};
