import { Link } from "react-router-dom";
import { ArrowRight, Cable, Cylinder, ShieldCheck } from "lucide-react";
import { MetricStrip } from "@/components/common/Bento";
import { SearchField } from "@/components/common/SearchField";
import { TablePagination } from "@/components/common/TableParts";
import { useSiteLabel } from "@/features/assets/hooks";
import { cablePath } from "@/features/assets/paths";
import { calendarDate } from "@/features/threats/calendarDate";
import { THREAT_MESSAGES } from "@/features/threats/config";
import { ROW_STATIC, TD } from "@/features/threats/tabs/table";
import {
  ActionCell,
  CODE_LINK,
  NoMatchRow,
  RowAction,
  TableCard,
  TableToolbar,
} from "@/features/threats/tabs/TableCard";
import { useTableView } from "@/features/threats/tabs/usePage";
import { ThreatEmptyState } from "@/features/threats/ThreatEmptyState";
import { threatPath } from "@/features/threats/rules";
import { ThreatPageBar } from "@/features/threats/ThreatPageBar";
import { protectedCables } from "./rules";
import { useRollers } from "./store";

/** Protected cables: the spans that carry rollers, with how many, their total length and the last installation. */
export function ProtectedCablesPage({ description }: { description: string }) {
  const site = useSiteLabel();
  const cables = protectedCables(useRollers());
  const { rows, footer, sort, query, search } = useTableView(cables, {
    fields: (row) => [row.cableCode, site(row.siteId)],
    values: {
      cable: (row) => row.cableCode,
      rollers: (row) => row.rollers,
      length: (row) => row.lengthM,
      installed: (row) => row.lastInstalled,
    },
  });
  const inventory = threatPath("animal", "deterrent", "inventory");

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta={`${cables.length} protected ${cables.length === 1 ? "span" : "spans"}.`}
      />
      {!cables.length ? (
        <ThreatEmptyState
          title="No protected cables"
          message={THREAT_MESSAGES.noRollers}
        />
      ) : (
        <>
          <MetricStrip
            title="Protection in place"
            description="Cable spans that carry rollers."
            icon={ShieldCheck}
            tone="online"
            items={[
              {
                key: "spans",
                label: "Protected spans",
                value: String(cables.length),
                caption: "With at least one roller",
              },
              {
                key: "rollers",
                label: "Roller records",
                value: String(
                  cables.reduce((sum, row) => sum + row.rollers, 0),
                ),
                caption: "Across these spans",
                to: inventory,
              },
              {
                key: "length",
                label: "Protected length",
                value: `${cables.reduce((sum, row) => sum + row.lengthM, 0).toLocaleString("en-US")} m`,
                caption: "Sum of roller lengths",
              },
            ]}
          />
          <TableCard
            title="Protected cables"
            icon={Cable}
            description="Open the span in the asset register, or see the rollers on it."
            label="Protected cables"
            minWidth="min-w-[860px]"
            toolbar={
              <TableToolbar count={`${footer.total} of ${cables.length} spans`}>
                <SearchField
                  label="Search protected cables"
                  placeholder="Cable or site"
                  value={query}
                  onChange={search}
                />
              </TableToolbar>
            }
            sort={sort}
            heads={[
              { label: "Cable", sortKey: "cable" },
              { label: "Site" },
              { label: "Roller records", align: "right", sortKey: "rollers" },
              { label: "Protected length", align: "right", sortKey: "length" },
              { label: "Last installed", sortKey: "installed", first: "desc" },
              { label: "Actions", hidden: true, action: true },
            ]}
            footer={
              <TablePagination {...footer} range noun={["span", "spans"]} />
            }
          >
            {!rows.length && (
              <NoMatchRow
                columns={6}
                message={`No protected cable matches "${query}".`}
                onClear={() => search("")}
              />
            )}
            {rows.map((row) => (
              <tr key={row.cableId ?? row.cableCode} className={ROW_STATIC}>
                <td className={TD}>
                  {row.cableId ? (
                    <Link to={cablePath(row.cableId)} className={CODE_LINK}>
                      {row.cableCode}
                    </Link>
                  ) : (
                    row.cableCode
                  )}
                </td>
                <td className={`${TD} text-foreground`}>{site(row.siteId)}</td>
                <td className={`${TD} text-right tabular-nums text-foreground`}>
                  {row.rollers}
                </td>
                <td className={`${TD} text-right tabular-nums text-foreground`}>
                  {row.lengthM} m
                </td>
                <td className={`${TD} text-foreground`}>
                  {calendarDate(row.lastInstalled)}
                </td>
                <ActionCell>
                  <RowAction
                    quiet
                    label="See rollers"
                    name={row.cableCode}
                    icon={Cylinder}
                    to={`${inventory}?q=${encodeURIComponent(row.cableCode)}`}
                  />
                  {row.cableId && (
                    <RowAction
                      label="Open cable"
                      name={row.cableCode}
                      icon={ArrowRight}
                      to={cablePath(row.cableId)}
                    />
                  )}
                </ActionCell>
              </tr>
            ))}
          </TableCard>
        </>
      )}
    </div>
  );
}
