import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Check,
  ChevronRight,
  ClipboardList,
  Cylinder,
  GitCompareArrows,
  Plus,
  Workflow,
  Wrench,
  X,
} from "lucide-react";
import { BentoCard } from "@/components/common/Bento";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/common/SearchField";
import { TablePagination } from "@/components/common/TableParts";
import type { FalconEvent } from "@/data/events";
import { ActionButton } from "@/features/threats/ActionButton";
import { calendarDate } from "@/features/threats/calendarDate";
import { THREAT_MESSAGES } from "@/features/threats/config";
import { canThreat } from "@/features/threats/rules";
import { ROW, TD } from "@/features/threats/tabs/table";
import {
  ActionCell,
  CODE_LINK,
  NoMatchRow,
  RowMenu,
  TableCard,
  TableToolbar,
} from "@/features/threats/tabs/TableCard";
import { useRollers } from "@/features/deterrent/store";
import { rollerPath } from "@/features/assets/paths";
import { useAssetsSnapshot } from "@/features/assets/hooks";
import { useTableView } from "@/features/threats/tabs/usePage";
import { ThreatEmptyState } from "@/features/threats/ThreatEmptyState";
import { ThreatPageBar } from "@/features/threats/ThreatPageBar";
import type { ThreatDefinition } from "@/features/threats/types";
import { useUiMode } from "@/hooks/useUiMode";
import type { UserRole } from "@/lib/permissions";
import { cn, EMPTY_VALUE } from "@/lib/utils";
import { PREVENTIVE_CFG, PREVENTIVE_MESSAGES, REQUEST_SOURCE_LABEL, STEP_SHORT } from "./config";
import { NewRequestDialog } from "./NewRequestDialog";
import { DecisionDialog } from "./DecisionDialog";
import { impactPath, recordInstallationPath, requestPath } from "./paths";
import { availableActions } from "./rules";
import { StageBadge } from "./StageBadge";
import { preventiveApi } from "./store";
import type { InstallationRequest, RequestStage } from "./types";

/** Installation requests: the three steps with their counts, which filter the table below. */
export function RequestsPage({
  threat,
  requests,
  events,
  role,
  siteId,
  description,
}: {
  threat: ThreatDefinition;
  requests: InstallationRequest[];
  events: FalconEvent[];
  role: UserRole;
  siteId: string;
  description: string;
}) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { isTablet } = useUiMode();
  const [newOpen, setNewOpen] = useState(params.get("new") === "1");
  const stage = params.get("stage") as RequestStage | null;
  const counts = useMemo(
    () =>
      Object.fromEntries(
        [...PREVENTIVE_CFG.requestSteps, "Rejected"].map((step) => [
          step,
          requests.filter((item) => item.stage === step).length,
        ]),
      ),
    [requests],
  );
  const shown = useMemo(
    () =>
      requests
        .filter((item) => !stage || item.stage === stage)
        .sort((a, b) => b.id.localeCompare(a.id)),
    [requests, stage],
  );
  const rollers = useRollers();
  /** The span is known once the installation is recorded. */
  const { cables } = useAssetsSnapshot();
  // The span of the installed roller, else the span the field app chose on the request.
  const spanOf = (item: InstallationRequest) =>
    (item.record && rollers.find((row) => row.key === item.record!.protectionId)?.span) ||
    (item.cableId ? cables.find((cable) => cable.id === item.cableId)?.spanLabel : null) ||
    null;
  const { rows, footer, sort, query, search } = useTableView(shown, {
    fields: (item) => [item.id, item.reason, item.event.id, spanOf(item), item.requestedBy, item.source ? REQUEST_SOURCE_LABEL[item.source] : null],
    values: {
      request: (item) => item.id,
      date: (item) => item.plannedFor,
    },
  });
  const [decision, setDecision] = useState<{ id: string; action: "approve" | "reject" } | null>(null);
  /** What the request waits for, under its step. */
  const waitsFor = (item: InstallationRequest) =>
    item.stage === "Requested" ? "Waiting for approval" : item.stage === "Approved" ? "Waiting for installation" : item.stage === "Completed" ? (item.record?.rollerCode ?? "Installed") : "Closed";
  /** Everything this role can do with a request now. */
  const rowMenu = (item: InstallationRequest) => {
    const actions = availableActions(role, item);
    return [
      { label: "See request", icon: ClipboardList, to: requestPath(item.id) },
      ...(actions.includes("approve") ? [{ label: "Approve", icon: Check, onClick: () => setDecision({ id: item.id, action: "approve" }) }] : []),
      ...(actions.includes("reject") ? [{ label: "Reject", icon: X, onClick: () => setDecision({ id: item.id, action: "reject" }) }] : []),
      ...(actions.includes("record") ? [{ label: "Record installation", icon: Wrench, to: recordInstallationPath(item.id) }] : []),
      ...(item.record
        ? [
            { label: "See roller", icon: Cylinder, to: rollerPath(item.record.protectionId) },
            { label: "See before and after", icon: GitCompareArrows, to: impactPath(item.record.rollerCode) },
          ]
        : []),
    ];
  };
  const setStage = (value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set("stage", value);
    else next.delete("stage");
    setParams(next, { replace: true });
    footer.onPage(1);
  };
  const blocked = !preventiveApi.available
    ? PREVENTIVE_MESSAGES.notAvailable
    : !canThreat(role, threat.id, "preventive.request")
      ? "Requests come from the field team. Your role cannot send one."
      : undefined;
  const newButton = (
    <ActionButton
      label="New request"
      icon={Plus}
      disabledReason={blocked}
      onClick={() => setNewOpen(true)}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta={
          <>
            {`${requests.length} ${requests.length === 1 ? "request" : "requests"}, `}
            {counts.Rejected ? (
              <button
                type="button"
                onClick={() => setStage("Rejected")}
                className="text-link hover:underline"
              >
                {counts.Rejected} rejected
              </button>
            ) : (
              "0 rejected"
            )}
            .
            {stage && (
              <>
                {` ${shown.length} ${stage.toLowerCase()} shown. `}
                <button
                  type="button"
                  onClick={() => setStage(null)}
                  className="font-medium text-link hover:underline"
                >
                  Show all
                </button>
              </>
            )}
          </>
        }
        actions={newButton}
      />

      {/* The flow as one stepper. Each step filters the table; the count is the requests at that step. */}
      <BentoCard
        flush
        title="Installation flow"
        icon={Workflow}
        description="Every request moves left to right. Choose a step to see the requests at it."
        action={
          stage && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setStage(null)}
              className={cn(
                "gap-1.5",
                isTablet ? "h-11 px-4 text-sm" : "h-8 px-3 text-xs",
              )}
            >
              <X className="size-3.5" />
              Show all
            </Button>
          )
        }
      >
        <ol
          aria-label="Installation flow"
          className="flex overflow-x-auto no-scrollbar"
        >
          {PREVENTIVE_CFG.requestSteps.map((step, index) => {
            const active = stage === step;
            const last = index === PREVENTIVE_CFG.requestSteps.length - 1;
            return (
              <li
                key={step}
                className={cn(
                  "relative min-w-60 flex-1 border-border",
                  index > 0 && "border-l",
                )}
              >
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStage(active ? null : step)}
                  className={cn(
                    "flex h-full w-full items-center gap-3 py-3 pl-5 pr-5 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary",
                    isTablet && "min-h-16",
                    active
                      ? "bg-status-info-tint ring-1 ring-inset ring-status-info-border"
                      : "hover:bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs",
                      active
                        ? "border-status-info-border text-status-info"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-semibold text-foreground">
                      {step}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {STEP_SHORT[step]}
                    </span>
                  </span>
                  <span className="type-24 font-semibold tabular-nums text-foreground">
                    {counts[step]}
                  </span>
                </button>
                {!last && (
                  <ChevronRight
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-2 top-1/2 z-10 size-4 -translate-y-1/2 rounded-full border border-border bg-card p-0.5 text-muted-foreground"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </BentoCard>

      {!shown.length ? (
        <ThreatEmptyState
          title="No requests"
          message={
            stage
              ? `No requests at ${stage.toLowerCase()}.`
              : THREAT_MESSAGES.noRequests
          }
          action={stage ? undefined : newButton}
        />
      ) : (
        <TableCard
          title={stage ? `Requests at ${stage.toLowerCase()}` : "All requests"}
          icon={ClipboardList}
          description="Open a row to see the request and its next step."
          label="Installation requests"
          minWidth="min-w-[1000px]"
          toolbar={
            <TableToolbar count={`${footer.total} of ${shown.length} requests`}>
              <SearchField
                label="Search requests"
                placeholder="Request, reason, event or span"
                value={query}
                onChange={search}
              />
            </TableToolbar>
          }
          sort={sort}
          heads={[
            { label: "Request", sortKey: "request", first: "desc", className: "w-[14%]" },
            { label: "Why and where", className: "w-[30%]" },
            { label: "Event", className: "w-[16%]" },
            { label: "Step", className: "w-[20%]" },
            { label: "Installation date", sortKey: "date", first: "desc" },
            { label: "Actions", hidden: true, action: true },
          ]}
          footer={
            <TablePagination {...footer} range noun={["request", "requests"]} />
          }
        >
          {!rows.length && (
            <NoMatchRow
              columns={6}
              message={`No request matches "${query}".`}
              onClear={() => search("")}
            />
          )}
          {rows.map((item) => (
            <tr
              key={item.id}
              className={ROW}
              onClick={() => navigate(requestPath(item.id))}
            >
              <td className={TD}>
                <span className="flex flex-col items-start">
                  <Link
                    to={requestPath(item.id)}
                    onClick={(event) => event.stopPropagation()}
                    className={`${CODE_LINK} font-mono`}
                  >
                    {item.id}
                  </Link>
                  <span className="text-muted-foreground">by {item.requestedBy}</span>
                </span>
              </td>
              <td className={cn(TD, "max-w-80")}>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-foreground" title={item.reason}>
                    {item.reason}
                  </span>
                  <span className="truncate text-muted-foreground">
                    {spanOf(item) ? `Cable span ${spanOf(item)}` : "Cable span set at installation"}
                  </span>
                </span>
              </td>
              <td className={TD}>
                <span className="flex flex-col items-start">
                  <Link
                    to={`/events/${events.find((event) => event.id === item.event.id)?.uuid ?? item.event.id}`}
                    onClick={(event) => event.stopPropagation()}
                    className={`${CODE_LINK} font-mono`}
                  >
                    {item.event.id}
                  </Link>
                  {item.source && (
                    <span className="text-muted-foreground">
                      {REQUEST_SOURCE_LABEL[item.source]}
                    </span>
                  )}
                </span>
              </td>
              <td className={TD}>
                <span className="flex items-center gap-2">
                  <StageBadge stage={item.stage} />
                  <span className="text-muted-foreground">{waitsFor(item)}</span>
                </span>
              </td>
              <td className={`${TD} text-foreground`}>
                {item.plannedFor ? (
                  <span className="flex flex-col">
                    {calendarDate(item.plannedFor)}
                    {item.assignedTeam && <span className="text-muted-foreground">{item.assignedTeam}</span>}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </td>
              <ActionCell>
                <RowMenu name={item.id} items={rowMenu(item)} />
              </ActionCell>
            </tr>
          ))}
        </TableCard>
      )}

      <DecisionDialog requestId={decision?.id ?? ""} action={decision?.action ?? null} onClose={() => setDecision(null)} />
      <NewRequestDialog
        open={newOpen}
        onOpenChange={(next) => {
          setNewOpen(next);
          if (next || !params.has("new")) return;
          const clean = new URLSearchParams(params);
          ["new", "event"].forEach((key) => clean.delete(key));
          setParams(clean, { replace: true });
        }}
        threatId={threat.id}
        siteId={siteId}
        events={events}
        sourceEventId={params.get("event")}
        onCreated={(id) => navigate(requestPath(id))}
      />
    </div>
  );
}
