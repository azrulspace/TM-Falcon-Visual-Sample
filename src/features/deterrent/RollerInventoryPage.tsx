import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardCheck, Cylinder, ListChecks } from "lucide-react";
import { MetricStrip } from "@/components/common/Bento";
import { SearchField } from "@/components/common/SearchField";
import { TablePagination } from "@/components/common/TableParts";
import { useSiteLabel } from "@/features/assets/hooks";
import { rollerPath } from "@/features/assets/paths";
import { FIELD_MESSAGES } from "@/features/field/config";
import { canEditFieldSettings } from "@/features/field/settings";
import { ChecklistDialog } from "@/features/field/SettingsDialogs";
import { ActionButton } from "@/features/threats/ActionButton";
import { calendarDate } from "@/features/threats/calendarDate";
import { THREAT_MESSAGES } from "@/features/threats/config";
import { canThreat } from "@/features/threats/rules";
import { ROW, TD } from "@/features/threats/tabs/table";
import {
  ActionCell,
  CODE_LINK,
  NoMatchRow,
  TableCard,
  TableToolbar,
} from "@/features/threats/tabs/TableCard";
import { useTableView } from "@/features/threats/tabs/usePage";
import { ThreatEmptyState } from "@/features/threats/ThreatEmptyState";
import { ThreatPageBar } from "@/features/threats/ThreatPageBar";
import type { ThreatDefinition } from "@/features/threats/types";
import { useUiMode } from "@/hooks/useUiMode";
import type { UserRole } from "@/lib/permissions";
import { cn, EMPTY_VALUE } from "@/lib/utils";
import { ConditionBadge, InspectionStatusBadge } from "./badges";
import { DETERRENT_CFG, DETERRENT_MESSAGES } from "./config";
import { RequestInspectionDialog } from "./dialogs";
import { inspectionsOf, latestInspection, openInspection } from "./rules";
import { deterrentApi, useDeterrent, useRollers } from "./store";

const FILTERS = ["All", ...DETERRENT_CFG.conditions] as const;

/** Why a role cannot ask for an inspection or record an observation, if it cannot. */
export const deterrentBlocked = (role: UserRole) =>
  !deterrentApi.available
    ? DETERRENT_MESSAGES.notAvailable
    : !canThreat(role, "animal", "deterrent.observe")
      ? DETERRENT_MESSAGES.forbidden
      : undefined;

/** Roller inventory: every installed roller with its latest inspected condition. */
export function RollerInventoryPage({
  threat,
  role,
  description,
}: {
  threat: ThreatDefinition;
  role: UserRole;
  description: string;
}) {
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const site = useSiteLabel();
  const [asking, setAsking] = useState(false);
  const [editingChecklist, setEditingChecklist] = useState(false);
  /** The roller of the row that asked, or null from the page button. */
  const [askFor, setAskFor] = useState<string | null>(null);
  const ask = (key: string | null) => {
    setAskFor(key);
    setAsking(true);
  };
  const filter =
    FILTERS.find((item) => item === params.get("condition")) ?? "All";
  const all = rollers.map((row) => ({
    ...row,
    latest: latestInspection(inspections, row.key),
    current: inspectionsOf(inspections, row.key)[0] ?? null,
  }));
  const shown = all.filter(
    (row) => filter === "All" || row.latest?.condition === filter,
  );
  const { rows, footer, sort, query, search } = useTableView(shown, {
    // A link from another page can arrive with a cable or roller to look for.
    initialQuery: params.get("q") ?? "",
    fields: (row) => [row.code, row.cableCode, row.span, site(row.siteId)],
    values: {
      code: (row) => row.code,
      span: (row) => row.span,
      length: (row) => row.lengthM,
      inspected: (row) => row.latest?.inspectedAt,
    },
  });
  const needWork = all.filter(
    (row) => row.latest && row.latest.condition !== "Good",
  ).length;

  if (!all.length)
    return (
      <ThreatEmptyState
        title="No rollers"
        message={THREAT_MESSAGES.noRollers}
      />
    );

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta={`${all.length} roller ${all.length === 1 ? "record" : "records"}, ${needWork} ${needWork === 1 ? "needs" : "need"} work.`}
        actions={
          <>
            <ActionButton
              variant="outline"
              label="Inspection checklist"
              icon={ListChecks}
              disabledReason={canEditFieldSettings(role) ? undefined : FIELD_MESSAGES.settingsForbidden}
              onClick={() => setEditingChecklist(true)}
            />
            <ActionButton
              label="Request inspection"
              icon={ClipboardCheck}
              disabledReason={deterrentBlocked(role)}
              onClick={() => ask(null)}
            />
          </>
        }
      />

      <MetricStrip
        title="Roller fleet"
        description="Each figure opens the rollers it counts."
        icon={Cylinder}
        items={[
          {
            key: "all",
            label: "Roller records",
            value: String(all.length),
            caption: `${all.reduce((sum, row) => sum + row.lengthM, 0).toLocaleString("en-US")} m of cable covered`,
            to: "?",
          },
          ...DETERRENT_CFG.conditions.map((condition) => ({
            key: condition,
            label: condition,
            value: String(
              all.filter((row) => row.latest?.condition === condition).length,
            ),
            caption:
              condition === "Good"
                ? "Last inspection found it working"
                : condition === "Broken"
                  ? "Needs repair or replacement"
                  : "Work has started",
            tone:
              condition === "Good"
                ? ("online" as const)
                : condition === "Broken"
                  ? ("critical" as const)
                  : ("warning" as const),
            to: `?condition=${encodeURIComponent(condition)}`,
          })),
        ]}
      />

      {!shown.length ? (
        <ThreatEmptyState
          title="No rollers"
          message={`No roller is marked ${filter.toLowerCase()}. Choose Roller records above to see them all.`}
        />
      ) : (
        <TableCard
          title="Rollers"
          icon={Cylinder}
          description={
            filter === "All"
              ? "Every installed roller with its latest inspected condition."
              : `Rollers marked ${filter.toLowerCase()}.`
          }
          action={
            <div
              role="group"
              aria-label="Condition"
              className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-0.5 no-scrollbar"
            >
              {FILTERS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={filter === item}
                  onClick={() => {
                    const next = new URLSearchParams(params);
                    if (item === "All") next.delete("condition");
                    else next.set("condition", item);
                    setParams(next, { replace: true });
                    footer.onPage(1);
                  }}
                  className={cn(
                    "flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary",
                    isTablet ? "h-11 px-4 text-sm" : "h-8 px-3 text-xs",
                    filter === item
                      ? "bg-segment-active font-semibold text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item}
                  <span className="rounded-md bg-card px-1.5 font-mono tabular-nums text-muted-foreground">
                    {item === "All"
                      ? all.length
                      : all.filter((row) => row.latest?.condition === item)
                          .length}
                  </span>
                </button>
              ))}
            </div>
          }
          label={`Rollers of ${threat.name}`}
          minWidth="min-w-[1040px]"
          toolbar={
            <TableToolbar count={`${footer.total} of ${all.length} rollers`}>
              <SearchField
                label="Search rollers"
                placeholder="Roller, cable, span or site"
                value={query}
                onChange={search}
              />
            </TableToolbar>
          }
          sort={sort}
          heads={[
            { label: "Roller", sortKey: "code" },
            { label: "Cable span", sortKey: "span" },
            { label: "Length", align: "right", sortKey: "length" },
            { label: "Condition" },
            { label: "Inspection status" },
            { label: "Last inspected", sortKey: "inspected", first: "desc" },
            { label: "Actions", hidden: true, action: true },
          ]}
          footer={
            <TablePagination {...footer} range noun={["roller", "rollers"]} />
          }
        >
          {!rows.length && (
            <NoMatchRow
              columns={7}
              message={`No roller matches "${query}".`}
              onClear={() => search("")}
            />
          )}
          {rows.map((row) => (
            <tr
              key={row.key}
              className={ROW}
              onClick={() => navigate(rollerPath(row.key))}
            >
              <td className={TD}>
                <Link
                  to={rollerPath(row.key)}
                  onClick={(event) => event.stopPropagation()}
                  className={`${CODE_LINK} font-mono`}
                >
                  {row.code}
                </Link>
              </td>
              <td className={TD}>
                <span className="flex flex-col">
                  <span className="text-foreground">{row.span}</span>
                  <span className="text-muted-foreground">
                    {site(row.siteId)}
                  </span>
                </span>
              </td>
              <td className={`${TD} text-right tabular-nums text-foreground`}>
                {row.lengthM} m
              </td>
              <td className={TD}>
                <ConditionBadge condition={row.latest?.condition ?? null} />
              </td>
              <td className={TD}>
                {row.current ? (
                  <InspectionStatusBadge status={row.current.status} />
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </td>
              <td className={TD}>
                {row.latest ? (
                  <span className="flex flex-col">
                    <span className="text-foreground">
                      {calendarDate(row.latest.inspectedAt!)}
                    </span>
                    <span className="text-muted-foreground">
                      {row.latest.inspectedBy}
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </td>
              <ActionCell>
                <ActionButton
                  variant="outline"
                  label="Request inspection"
                  ariaLabel={`Request inspection of ${row.code}`}
                  icon={ClipboardCheck}
                  disabledReason={
                    deterrentBlocked(role) ??
                    (openInspection(inspections, row.key)
                      ? DETERRENT_MESSAGES.openInspection
                      : undefined)
                  }
                  onClick={() => ask(row.key)}
                />
              </ActionCell>
            </tr>
          ))}
        </TableCard>
      )}

      <ChecklistDialog open={editingChecklist} onOpenChange={setEditingChecklist} />
      <RequestInspectionDialog
        open={asking}
        onOpenChange={setAsking}
        rollers={rollers}
        rollerKey={askFor}
      />
    </div>
  );
}
