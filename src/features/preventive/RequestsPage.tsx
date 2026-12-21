import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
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
  RowAction,
  TableCard,
  TableToolbar,
} from "@/features/threats/tabs/TableCard";
import { useRollers } from "@/features/deterrent/store";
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
import { recordInstallationPath, requestPath } from "./paths";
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
  /** The one thing this role can do next with a request, or just open it. */
  const nextStep = (item: InstallationRequest) => {
    const actions = availableActions(role, item);
    if (actions.includes("approve"))
      return {
        label: "Review",
        icon: ClipboardCheck,
        to: requestPath(item.id),
      };
    if (actions.includes("record"))
      return {
        label: "Record installation",
        icon: Wrench,
        to: recordInstallationPath(item.id),
      };
    return { label: "Open", icon: ArrowRight, to: requestPath(item.id) };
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
          description="Open a row for the request. The button is the next step your role can take."
          label="Installation requests"
          minWidth="min-w-[1280px]"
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
            { label: "Request", sortKey: "request", first: "desc" },
            {
              label: "Cable span",
              info: "The field app names the span with the request. Otherwise the span is chosen when the installation is recorded.",
            },
            { label: "Reason" },
            { label: "Event" },
            {
              label: "Source",
              info: "Field report, AI priority site or Map for requests from the field app. Requests from the web have none.",
            },
            { label: "Requested by" },
            { label: "Step" },
            { label: "Installation date", sortKey: "date", first: "desc" },
            { label: "Actions", hidden: true, action: true },
          ]}
          footer={
            <TablePagination {...footer} range noun={["request", "requests"]} />
          }
        >
          {!rows.length && (
            <NoMatchRow
              columns={9}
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
                <Link
                  to={requestPath(item.id)}
                  onClick={(event) => event.stopPropagation()}
                  className={`${CODE_LINK} font-mono`}
                >
                  {item.id}
                </Link>
              </td>
              <td
                className={cn(
                  TD,
                  spanOf(item) ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {spanOf(item) ?? "Set at installation"}
              </td>
              <td
                className={cn(TD, "max-w-64 truncate text-foreground")}
                title={item.reason}
              >
                {item.reason}
              </td>
              <td className={TD}>
                <Link
                  to={`/events/${events.find((event) => event.id === item.event.id)?.uuid ?? item.event.id}`}
                  onClick={(event) => event.stopPropagation()}
                  className={`${CODE_LINK} font-mono`}
                >
                  {item.event.id}
                </Link>
              </td>
              <td className={TD}>
                {item.source ? (
                  <span className="inline-flex h-6 items-center rounded-[6px] border border-border bg-muted px-2 text-xs font-medium text-foreground">
                    {REQUEST_SOURCE_LABEL[item.source]}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </td>
              <td className={`${TD} text-foreground`}>{item.requestedBy}</td>
              <td className={TD}>
                <StageBadge stage={item.stage} />
              </td>
              <td className={`${TD} text-foreground`}>
                {item.plannedFor ? (
                  calendarDate(item.plannedFor)
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </td>
              <ActionCell>
                <RowAction {...nextStep(item)} name={item.id} />
              </ActionCell>
            </tr>
          ))}
        </TableCard>
      )}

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
