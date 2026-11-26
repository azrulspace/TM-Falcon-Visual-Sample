import React, { useState, useMemo } from 'react';
import { ChevronDown, Copy, Check, Database, Code2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/contexts/ToastContext';
import { cn } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';

const VENDOR_OPEN_STORAGE_KEY = 'falcon_event_vendor_data_open';
const RAW_PAYLOAD_OPEN_STORAGE_KEY = 'falcon_event_raw_payload_open';

export interface VendorDataCardProps {
  event: FalconEvent | EventDetailViewModel;
  defaultExpanded?: boolean;
}

function readStoredBoolean(key: string, fallback: boolean): boolean {
  try {
    const val = localStorage.getItem(key);
    if (val === 'true') return true;
    if (val === 'false') return false;
  } catch {
    // Ignore storage access failures
  }
  return fallback;
}

export const VendorDataCard: React.FC<VendorDataCardProps> = ({
  event,
  defaultExpanded,
}) => {
  const { addToast } = useToast();

  // Collapsed by default; persists open/closed preference per user
  const [isExpanded, setIsExpanded] = useState<boolean>(() => {
    if (defaultExpanded !== undefined) return defaultExpanded;
    return readStoredBoolean(VENDOR_OPEN_STORAGE_KEY, false);
  });

  const [isRawExpanded, setIsRawExpanded] = useState<boolean>(() =>
    readStoredBoolean(RAW_PAYLOAD_OPEN_STORAGE_KEY, false)
  );

  const [copiedField, setCopiedField] = useState<string | null>(null);

  const toggleExpanded = () => {
    setIsExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(VENDOR_OPEN_STORAGE_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const toggleRawExpanded = () => {
    setIsRawExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(RAW_PAYLOAD_OPEN_STORAGE_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const copyToClipboard = (text: string, label: string, fieldKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    addToast('info', `${label} copied to clipboard`);
    setTimeout(() => {
      setCopiedField((prev) => (prev === fieldKey ? null : prev));
    }, 2000);
  };

  // Extract truthful vendor fields (zero hardcoded fallback fabrication)
  const vm = event as EventDetailViewModel;
  const v = vm.vendorData;
  const rawPayload: Record<string, unknown> = useMemo(() => {
    return (v?.rawPayload || v?.rawJson || (event as FalconEvent).rawJson || {}) as Record<
      string,
      unknown
    >;
  }, [v, event]);

  const vendorCode = v?.vendorCode ?? (rawPayload.vendorCode ? String(rawPayload.vendorCode) : null);
  const ruleName = v?.rule ?? (rawPayload.rule ? String(rawPayload.rule) : null);
  const ruleId = v?.ruleId ?? (rawPayload.ruleId ? String(rawPayload.ruleId) : null);
  const category = v?.category ?? (rawPayload.category ? String(rawPayload.category) : null);
  const subCategory = v?.subCategory ?? (rawPayload.subCategory ? String(rawPayload.subCategory) : null);
  const vendorPriority = v?.vendorPriority ?? (rawPayload.vendorPriority !== undefined ? String(rawPayload.vendorPriority) : null);
  const vendorPriorityColor = v?.vendorPriorityColor ?? (rawPayload.vendorPriorityColor ? String(rawPayload.vendorPriorityColor) : null);
  const state = v?.state ?? (rawPayload.state !== undefined ? String(rawPayload.state) : null);
  const channel = v?.channel ?? (rawPayload.channel ? String(rawPayload.channel) : null);
  const channelId = v?.channelId ?? (rawPayload.channelId ? String(rawPayload.channelId) : null);
  const channelType = v?.channelType ?? (rawPayload.channelType ? String(rawPayload.channelType) : null);

  const rawEntries = useMemo(() => Object.entries(rawPayload), [rawPayload]);
  const prettyRawJson = useMemo(() => JSON.stringify(rawPayload, null, 2), [rawPayload]);

  const ruleDisplay = [ruleName, ruleId].filter(Boolean).join(' · ') || '—';
  const categoryDisplay = [category, subCategory].filter(Boolean).join(' · ') || '—';
  const channelDisplay = [channel, channelId, channelType].filter(Boolean).join(' · ') || '—';

  return (
    <section
      aria-labelledby="vendor-data-heading"
      data-testid="vendor-data-card"
      className="flex flex-col rounded-xl border border-border bg-card overflow-hidden select-none"
    >
      {/* 1. Header: Unified 48px anatomy with visible chevron */}
      <button
        type="button"
        onClick={toggleExpanded}
        data-testid="vendor-data-toggle"
        className="w-full text-left h-12 px-4 bg-card flex items-center justify-between hover:bg-muted transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
        aria-expanded={isExpanded}
      >
        <div className="flex items-center gap-2">
          <Database className="size-4 text-primary shrink-0 stroke-[1.5]" />
          <h2 id="vendor-data-heading" className="text-sm font-semibold text-foreground">
            Vendor data
          </h2>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>{isExpanded ? 'Hide details' : 'Show details'}</span>
          <ChevronDown
            className={cn(
              'size-4 transition-transform duration-200 stroke-[1.5]',
              isExpanded && 'rotate-180'
            )}
          />
        </div>
      </button>

      {/* 2. Body */}
      {isExpanded && (
        <div className="p-5 border-t border-border flex flex-col gap-5 text-xs font-sans">
          <p className="text-xs text-muted-foreground">
            The event type is FALCON&apos;s reading of the vendor code.
          </p>

          {/* Clean core vendor fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">Vendor code</span>
              <span className="text-xs font-mono font-semibold text-foreground">
                {vendorCode || '—'}
              </span>
            </div>

            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">Rule</span>
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="text-xs font-mono text-foreground truncate" title={ruleDisplay}>
                  {ruleDisplay}
                </span>
                {ruleId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyToClipboard(ruleId, 'Rule ID', 'ruleId');
                    }}
                    className="size-8 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    title="Copy Rule ID"
                    aria-label="Copy Rule ID"
                  >
                    {copiedField === 'ruleId' ? (
                      <Check className="size-4 text-emerald-500 stroke-[1.5]" />
                    ) : (
                      <Copy className="size-4 stroke-[1.5]" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">Category</span>
              <span className="text-xs font-mono text-foreground break-all">
                {categoryDisplay}
              </span>
            </div>

            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">Vendor priority</span>
              {vendorPriority ? (
                <div className="flex items-center gap-1.5 font-mono text-xs text-foreground">
                  {vendorPriorityColor && (
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: vendorPriorityColor }}
                    />
                  )}
                  <span>{vendorPriority}</span>
                  {vendorPriorityColor && (
                    <>
                      <span className="text-muted-foreground">·</span>
                      <span className="text-muted-foreground">{vendorPriorityColor}</span>
                    </>
                  )}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">—</span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">State</span>
              <span className="text-xs font-mono text-foreground">{state || '—'}</span>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Channel</span>
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="text-xs font-mono text-foreground truncate" title={channelDisplay}>
                  {channelDisplay}
                </span>
                {channelId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyToClipboard(channelId, 'Channel ID', 'channelId');
                    }}
                    className="size-8 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    title="Copy Channel ID"
                    aria-label="Copy Channel ID"
                  >
                    {copiedField === 'channelId' ? (
                      <Check className="size-4 text-emerald-500 stroke-[1.5]" />
                    ) : (
                      <Copy className="size-4 stroke-[1.5]" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 3. Nested collapsed Raw payload section with Copy JSON */}
          <div className="border-t border-border pt-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={toggleRawExpanded}
                data-testid="raw-payload-toggle"
                aria-expanded={isRawExpanded}
                className="flex items-center gap-2 text-xs font-semibold text-foreground hover:text-primary transition-colors cursor-pointer min-h-[32px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
              >
                <Code2 className="size-4 text-muted-foreground stroke-[1.5]" />
                <span>Raw payload</span>
                <span className="text-xs font-normal text-muted-foreground">
                  ({rawEntries.length} fields)
                </span>
                <ChevronDown
                  className={cn(
                    'size-4 text-muted-foreground transition-transform duration-200 stroke-[1.5]',
                    isRawExpanded && 'rotate-180'
                  )}
                />
              </button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyToClipboard(prettyRawJson, 'Raw JSON payload', 'rawJson')}
                data-testid="copy-raw-json-btn"
                className="h-8 px-2.5 text-xs gap-1.5 border-border hover:bg-muted text-foreground cursor-pointer"
              >
                {copiedField === 'rawJson' ? (
                  <Check className="size-3.5 text-emerald-500 stroke-[1.5]" />
                ) : (
                  <Copy className="size-3.5 stroke-[1.5]" />
                )}
                <span>Copy JSON</span>
              </Button>
            </div>

            {isRawExpanded && (
              <div
                data-testid="raw-payload-content"
                className="flex flex-col gap-3 select-text"
              >
                {rawEntries.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No raw payload fields recorded.</p>
                ) : (
                  <>
                    <div className="rounded-lg border border-border bg-muted overflow-hidden divide-y divide-border">
                      {rawEntries.map(([key, val]) => (
                        <div
                          key={key}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 px-3 py-2 text-xs"
                        >
                          <span className="sm:col-span-5 font-mono text-muted-foreground break-all">
                            {key}
                          </span>
                          <span className="sm:col-span-7 font-mono text-foreground break-all">
                            {typeof val === 'string' ? val : JSON.stringify(val)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <pre className="p-3 rounded-lg border border-border bg-background text-xs font-mono text-foreground overflow-x-auto max-h-64 leading-relaxed">
                      {prettyRawJson}
                    </pre>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
