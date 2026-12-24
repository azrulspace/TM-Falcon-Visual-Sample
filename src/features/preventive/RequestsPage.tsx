import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Check,
  CalendarDays,
  ClipboardList,
  Cylinder,
  GitCompareArrows,
  Plus,
  Wrench,
  X,
} from "lucide-react";
import { SearchField } from "@/components/common/SearchField";
import { SegmentedRadio } from "@/components/common/SegmentedRadio";
import { TablePagination } from "@/components/common/TableParts";
import type { FalconEvent } from "@/data/events";
import { ActionButton } from "@/features/threats/ActionButton";
import { calendarDate } from "@/features/threats/calendarDate";
import { THREAT_MESSAGES } from "@/features/threats/config";
import { canThreat } from "@/features/threats/rules";
import { Section } from "@/features/threats/tabs/Section";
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
import { getServerNow } from "@/lib/dateTime";
import type { UserRole } from "@/lib/permissions";
import { cn, EMPTY_VALUE } from "@/lib/utils";
import { PREVENTIVE_MESSAGES, REQUEST_SOURCE_LABEL } from "./config";
import { NewRequestDialog } from "./NewRequestDialog";
import { DecisionDialog } from "./DecisionDialog";
import { impactPath, recordInstallationPath, requestPath } from "./paths";
import { availableActions, dueState, parseRequestView, requestsInOrder, scheduledRequests, todayMyt } from "./rules";
import { ScheduleCalendar } from "./ScheduleCalendar";
import { DueBadge, StageBadge } from "./StageBadge";
import { preventiveApi } from "./store";
import type { InstallationRequest, RequestStage } from "./types";

/** The step tabs, in the order of the work. Null shows every request. */
const STAGE_TABS: ReadonlyArray<RequestStage | null> = [null, "Requested", "Approved", "Completed", "Rejected"];

/** Requests: a list with one tab per step, or a calendar of the approved ones. What shows lives in the address. */
export function RequestsPage({
  threat,
  requests,
  events,
  role,
  siteId,
  siteName,
  description,
}: {
  threat: ThreatDefinition;
  requests: InstallationRequest[];
  events: FalconEvent[];
  role: UserRole;
  siteId: string;
  siteName: string;
  description: string;
}) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { isTablet } = useUiMode();
  const [newOpen, setNewOpen] = useState(params.get("new") === "1");
  const { view, stage } = parseRequestView(params);
  const today = todayMyt(getServerNow());
  const scheduled = scheduledRequests(requests);
  const late = scheduled.filter((item) => dueState(item.plannedFor!, today).state === "overdue").length;
  const shown = useMemo(() => requestsInOrder(requests).filter((item) => !stage || item.stage === stage), [requests, stage]);
  const rollers = useRollers();
  /** The span is known once the installation is recorded. */
  const { cables } = useAssetsSnapshot();
  // The span of the installed roller, else the span the field app chose on the request.
  const spanOf = (item: InstallationRequest) =>
    (item.record && rollers.find((row) => row.key === item.record!.protectionId)?.span) ||
    (item.cableId ? cables.find((cable) => cable.id === item.cableId)?.spanLabel : null) ||
    null;
  const { rows, footer, sort, query, search } = useTableView(shown, {
    fields: (item) => [item.id, item.reason, item.event.id, spanOf(item), item.requestedBy, item.assignedTeam, item.source ? REQUEST_SOURCE_LABEL[item.source] : null],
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
  const setParam = (key: "stage" | "view", value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    footer.onPage(1);
  };
  const blocked = !preventiveApi.available
    ? PREVENTIVE_MESSAGES.notAvailable
    : !canThreat(role, threat.id, "preventive.request")
      ? "Your role cannot send a request."
      : !events.length
        ? `No events at ${siteName} to request rollers for.`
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
        meta={`${requests.length} ${requests.length === 1 ? "request" : "requests"}${late ? `, ${late} ${late === 1 ? "installation" : "installations"} late` : ""}.`}
        actions={
          <>
            <SegmentedRadio
              label="Show requests as"
              value={view}
              onChange={(next) => setParam("view", next === "calendar" ? next : null)}
              options={[
                { value: "list", label: "List" },
                { value: "calendar", label: "Calendar" },
              ]}
            />
            {newButton}
          </>
        }
      />

      {view === "list" && (
        <div role="tablist" aria-label="Request step" className="flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-border bg-muted p-0.5 no-scrollbar">
          {STAGE_TABS.map((step) => {
            const active = stage === step;
            return (
              <button
                key={step ?? "All"}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setParam("stage", step)}
                className={cn(
                  "flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary",
                  isTablet ? "h-11 px-4 text-sm" : "h-8 px-3 text-xs",
                  active ? "bg-segment-active font-semibold text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {step ?? "All"}
                <span className="rounded-md bg-background px-1.5 font-mono text-xs tabular-nums text-muted-foreground">
                  {step ? requests.filter((item) => item.stage === step).length : requests.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {view === "calendar" ? (
        scheduled.length ? (
          <Section title="Installation calendar" icon={CalendarDays} description="Each approved installation on its date with the field team. Late ones are marked.">
            <ScheduleCalendar scheduled={scheduled} today={today} />
          </Section>
        ) : (
          <ThreatEmptyState icon={CalendarDays} title="No installations scheduled" message="Approved requests show here with their installation date." />
        )
      ) : !shown.length ? (
        <ThreatEmptyState
          title="No requests"
          message={
            stage
              ? `No requests at ${stage.toLowerCase()}.`
              : THREAT_MESSAGES.noneAtSite("requests", siteName)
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
            { label: "Why and where", className: "w-[26%]" },
            { label: "Event", className: "w-[13%]" },
            { label: "Step", className: "w-[21%]" },
            { label: "Installation date", sortKey: "date", first: "desc" },
            { label: "Field team" },
            { label: "Actions", hidden: true, action: true },
          ]}
          footer={
            <TablePagination {...footer} range noun={["request", "requests"]} />
          }
        >
          {!rows.length && (
            <NoMatchRow
              columns={7}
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
                  <span className="flex flex-col items-start gap-1">
                    {calendarDate(item.plannedFor)}
                    {item.stage === "Approved" && <DueBadge plannedFor={item.plannedFor} today={today} />}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </td>
              <td className={`${TD} text-foreground`}>{item.assignedTeam ?? <span className="text-muted-foreground">{EMPTY_VALUE}</span>}</td>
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
