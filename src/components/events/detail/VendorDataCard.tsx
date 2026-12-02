import React, { useMemo, useState } from 'react';
import { ChevronDown, Database } from 'lucide-react';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';

export interface VendorDataCardProps {
  event: FalconEvent | EventDetailViewModel;
  /** The store event with the vendor block and the raw attributes (E2). */
  sourceEvent?: FalconEvent | null;
}

const LONG_VALUE = 60;
const VENDOR_OPEN_STORAGE_KEY = 'falcon_event_vendor_data_open';

function readOpen(): boolean {
  try {
    return localStorage.getItem(VENDOR_OPEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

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
  // Collapsed by default; the choice is kept per browser.
  const [open, setOpen] = useState(readOpen);
  const toggle = () =>
    setOpen((prev) => {
      try {
        localStorage.setItem(VENDOR_OPEN_STORAGE_KEY, String(!prev));
      } catch {
        // The choice lasts until reload.
      }
      return !prev;
    });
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
      <button
        type="button"
        onClick={toggle}
        data-testid="vendor-data-toggle"
        aria-expanded={open}
        className="flex h-12 w-full cursor-pointer items-center justify-between px-4 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
      >
        <span className="flex items-center gap-2">
          <Database className="size-4 text-primary shrink-0" strokeWidth={1.5} />
          <h2 id="vendor-data-heading" className="text-sm font-semibold text-foreground">
            Vendor data
          </h2>
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>{open ? 'Hide details' : 'Show details'}</span>
          <ChevronDown className={cn('size-4 transition-transform duration-200', open && 'rotate-180')} strokeWidth={1.5} />
        </span>
      </button>
      {open && (
      <div className="p-5 border-t border-border flex flex-col gap-6 text-xs">
        <p className="text-xs text-muted-foreground">The event type is FALCON&apos;s reading of the vendor code.</p>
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
      )}
    </section>
  );
};
