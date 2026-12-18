import React from 'react';
import {
  FolderOpen,
  User,
  Clock,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useOverview } from '@/contexts/OverviewContext';
import type { ResolvedEntity } from '@/lib/selection';
import { events } from '@/data/events';
import { formatOverviewRelativeMYT } from '@/lib/dateTime';
import { EMPTY_VALUE, formatId } from '@/lib/utils';

export interface CasePopupContentProps {
  entity: ResolvedEntity;
  onClose: () => void;
}

export const CasePopupContent: React.FC<CasePopupContentProps> = ({ entity }) => {
  const { selectEntity } = useOverview();

  const c = entity.caseItem;
  const source = events.find((item) => formatId(item.id) === formatId(c?.sourceEventId));
  const sourceEventId = formatId(c?.sourceEventId) || EMPTY_VALUE;
  const sourceEventTitle = source?.type ?? 'Source event';
  const assigneeName = c?.assignee || 'Unassigned';
  const createdAt = formatOverviewRelativeMYT(c?.createdAt);

  return (
    <div className="space-y-3.5" data-testid="case-popup-content">
      {/* 1. Header & Title */}
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <FolderOpen className="size-4 text-purple-400 shrink-0" />
          <h3 className="text-sm font-bold text-foreground leading-snug">
            {c?.title || `Case ${entity.id}`}
          </h3>
        </div>
      </div>

      {/* 2. Key Details Grid */}
      <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-muted/40 border border-border text-xs">
        <div>
          <span className="text-[10px] text-muted-foreground block">Case ID</span>
          <span className="font-mono font-medium text-purple-400">{entity.id}</span>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block flex items-center gap-1">
            <User className="size-3 text-muted-foreground/70" />
            Assignee
          </span>
          <span className="text-foreground font-medium text-[11px] truncate block">
            {assigneeName}
          </span>
        </div>

        {/* Source Event Link */}
        <div className="col-span-2 border-t border-border/40 pt-1.5 flex items-center justify-between">
          <span className="text-[10px] text-muted-foreground flex items-center gap-1">
            <ShieldAlert className="size-3 text-muted-foreground/70" />
            Source event
          </span>
          <button
            type="button"
            onClick={() => selectEntity('event', sourceEventId, { fly: true })}
            className="font-mono text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer truncate max-w-[200px]"
            title={`View source event ${sourceEventId}`}
          >
            <span className="truncate">{sourceEventId} · {sourceEventTitle}</span>
          </button>
        </div>

        {/* Created Date */}
        <div className="col-span-2 border-t border-border/40 pt-1.5 flex items-center justify-between">
          <span className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Clock className="size-3 text-muted-foreground/70" />
            Created
          </span>
          <span className="font-mono text-muted-foreground text-[10.5px]">
            {createdAt}
          </span>
        </div>
      </div>
    </div>
  );
};

export const CasePopupFooter: React.FC<CasePopupContentProps> = ({ entity, onClose }) => {
  const navigate = useNavigate();

  return (
    <div className="w-full flex items-center justify-between gap-2" data-testid="case-popup-footer">
      <Button
        size="sm"
        onClick={() => {
          onClose();
          navigate(`/cases/${encodeURIComponent(entity.id)}`);
        }}
        className="h-8 px-3 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer flex items-center gap-1.5"
      >
        <span>Open case</span>
        <ExternalLink className="size-3" />
      </Button>
    </div>
  );
};
