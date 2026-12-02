import React, { useMemo } from 'react';
import { Database } from 'lucide-react';
import { EMPTY_VALUE } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';

export interface VendorDataCardProps {
  event: FalconEvent | EventDetailViewModel;
  /** The store event with the vendor block and the raw attributes (E2). */
  sourceEvent?: FalconEvent | null;
}

const LONG_VALUE = 60;

function isJsonText(value: string): boolean {
  const text = value.trim();
  return (text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']'));
}

/**
 * Vendor data (staging): the structured vendor fields, then every raw attribute in the order
 * Edge stored it. Labels are the raw keys and values show exactly as sent, so a reviewer can see
 * what Edge sent even when a value is bad. The vendor priority shows here only (SCRUM 438 rule 5).
 */
export const VendorDataCard: React.FC<VendorDataCardProps> = ({ event, sourceEvent }) => {
  const vm = event as EventDetailViewModel;
  const raw = (sourceEvent?.rawJson ?? vm.vendorData?.rawPayload ?? vm.vendorData?.rawJson ?? (event as FalconEvent).rawJson ?? {}) as Record<string, unknown>;
  const vendor = sourceEvent?.vendor;
  const v = vm.vendorData;
  const text = (value: unknown) => (value === undefined || value === null || value === '' ? null : String(value));

  const structured: Array<{ label: string; value: string | null }> = vendor
    ? [
        { label: 'Vendor code', value: vendor.code },
        { label: 'Rule', value: vendor.rule },
        { label: 'Category', value: vendor.category },
        { label: 'Vendor priority', value: `${vendor.priority} · ${vendor.priorityColor}` },
        { label: 'State', value: vendor.state },
        { label: 'Channel', value: vendor.channel },
      ]
    : [
        { label: 'Vendor code', value: text(v?.vendorCode ?? raw.vendorCode) },
        { label: 'Rule', value: [text(v?.rule ?? raw.rule), text(v?.ruleId ?? raw.ruleId)].filter(Boolean).join(' · ') || null },
        { label: 'Category', value: [text(v?.category ?? raw.category), text(v?.subCategory ?? raw.subCategory)].filter(Boolean).join(' · ') || null },
        { label: 'Vendor priority', value: [text(v?.vendorPriority ?? raw.vendorPriority), text(v?.vendorPriorityColor ?? raw.vendorPriorityColor)].filter(Boolean).join(' · ') || null },
        { label: 'State', value: text(v?.state ?? raw.state) },
        { label: 'Channel', value: [text(v?.channel ?? raw.channel), text(v?.channelId ?? raw.channelId), text(v?.channelType ?? raw.channelType)].filter(Boolean).join(' · ') || null },
      ];

  const STRUCTURED_KEYS = new Set(['vendorCode', 'rule', 'ruleId', 'category', 'subCategory', 'vendorPriority', 'vendorPriorityColor', 'state', 'channel', 'channelId', 'channelType']);
  const attributes = useMemo(
    () =>
      Object.entries(sourceEvent?.attributes ?? raw)
        .filter(([key]) => !STRUCTURED_KEYS.has(key))
        .map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)] as const),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourceEvent, raw],
  );

  return (
    <section aria-labelledby="vendor-data-heading" data-testid="vendor-data-card" className="flex flex-col rounded-xl border border-border bg-card overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <Database className="size-4 text-primary shrink-0" strokeWidth={1.5} />
          <h2 id="vendor-data-heading" className="text-sm font-semibold text-foreground">
            Vendor data
          </h2>
        </div>
        <p className="text-xs text-muted-foreground">The event type is FALCON&apos;s reading of the vendor code.</p>
      </div>
      <div className="p-5 flex flex-col gap-6 text-xs">
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
          {structured.map((field) => (
            <div key={field.label} className="flex flex-col gap-1 min-w-0">
              <dt className="text-muted-foreground">{field.label}</dt>
              <dd className="text-foreground break-words">{field.value ?? EMPTY_VALUE}</dd>
            </div>
          ))}
        </dl>
        {attributes.length > 0 && (
          <dl data-testid="vendor-raw-attributes" className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 border-t border-border pt-5">
            {attributes.map(([key, value]) => (
              <div key={key} className={value.length > LONG_VALUE ? 'flex flex-col gap-1 min-w-0 md:col-span-2' : 'flex flex-col gap-1 min-w-0'}>
                <dt className="text-muted-foreground">{key}</dt>
                <dd className={isJsonText(value) ? 'font-mono text-foreground break-words' : 'text-foreground break-words whitespace-normal'}>{value === '' ? EMPTY_VALUE : value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
};
