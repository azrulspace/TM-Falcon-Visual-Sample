import { History, Pencil, ScanSearch, SlidersHorizontal } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { InlineNote } from '@/components/common/InlineNote';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { DETECTION_GROUP_OBJECTS, THREAT_MESSAGES, UNASSIGNED_DETECTION_GROUPS } from '../config';
import type { ThreatConfiguration, ThreatDefinition } from '../types';
import { Section } from './Section';

/**
 * Configuration tab (TFV 357 FR 5 to FR 8). Each threat has its own set of rules, set by people,
 * not by AI. The rules are decided in a separate story, so the tab is read only for now and the
 * edit action says why. Detection objects come from the device Detection settings.
 */
export function ConfigurationTab({ threat, config, disabledReason }: { threat: ThreatDefinition; config: ThreatConfiguration; disabledReason: string | null }) {
  const readOnly = disabledReason !== null;
  return (
    <div className="flex flex-col gap-4">
      <InlineNote variant="info" title="Set by people, not by AI">
        Each threat has its own rules and parameters. Changing them for {threat.name.toLowerCase()} does not change any other threat.
      </InlineNote>

      <Section
        title="Rules and parameters"
        icon={SlidersHorizontal}
        meta={
          <div className="flex items-center gap-2">
            {readOnly && (
              <Badge variant="outline" className="rounded-[6px] text-muted-foreground">
                {disabledReason === THREAT_MESSAGES.configureForbidden ? 'Read only' : 'To be decided'}
              </Badge>
            )}
            <Tooltip>
              <TooltipTrigger
                render={
                  <span className="inline-flex">
                    <Button size="sm" variant="outline" disabled={readOnly} className="h-8 gap-1.5 px-3 text-xs">
                      <Pencil className="size-3.5" />
                      Edit rules
                    </Button>
                  </span>
                }
              />
              {disabledReason && <TooltipContent className="max-w-64 text-xs">{disabledReason}</TooltipContent>}
            </Tooltip>
          </div>
        }
      >
        {config.rules.length ? (
          <dl className="grid grid-cols-1 gap-x-8 gap-y-3 p-4 text-xs md:grid-cols-2">
            {config.rules.map((rule) => (
              <div key={rule.id} className="flex flex-col gap-1 border-b border-border pb-3">
                <dt className="text-muted-foreground">{rule.label}</dt>
                <dd className="text-foreground">{rule.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <div className="flex flex-col items-center gap-1 px-4 py-10 text-center">
            <p className="text-xs font-semibold text-foreground">{THREAT_MESSAGES.rulesEmpty}</p>
            <p className="max-w-md text-xs text-muted-foreground">The rules, conditions and parameters that decide when this threat is flagged are to be decided.</p>
          </div>
        )}
      </Section>

      <Section title="Detection objects" icon={ScanSearch} meta={<span className="text-xs text-muted-foreground">Set per camera on the device Detection tab</span>}>
        <div className="flex flex-col gap-4 p-4 text-xs">
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {threat.detectionGroups.map((group) => (
              <li key={group} className="rounded-lg border border-border p-3">
                <p className="font-semibold text-foreground">{group}</p>
                <p className="mt-1 text-muted-foreground">{(DETECTION_GROUP_OBJECTS[group] ?? []).join(', ')}</p>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground">
            Not watched by any threat yet: {UNASSIGNED_DETECTION_GROUPS.join(' and ')}.
          </p>
        </div>
      </Section>

      <Section title="Change history" icon={History}>
        {config.audit.length ? (
          <ol className="divide-y divide-border text-xs">
            {config.audit.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-0.5 px-4 py-3">
                <span className="text-foreground">
                  {entry.ruleId}: {entry.before} to {entry.after}
                </span>
                <span className="text-muted-foreground">
                  {entry.by}, {formatAbsoluteMYT(entry.at)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="px-4 py-6 text-center text-xs text-muted-foreground">No changes recorded yet. Every change will show the user, the time, and the previous and new values.</p>
        )}
      </Section>
    </div>
  );
}
