import { useState } from "react";
import { Link } from "react-router-dom";
import { Cable, Eye, Plus } from "lucide-react";
import { cablePath } from "@/features/assets/paths";
import type { FalconEvent } from "@/data/events";
import { ActionButton } from "@/features/threats/ActionButton";
import { THREAT_MESSAGES } from "@/features/threats/config";
import { CardSelect } from "@/components/common/CardSelect";
import { SearchField } from "@/components/common/SearchField";
import { MetricStrip } from "@/components/common/Bento";
import { Section } from "@/features/threats/tabs/Section";
import { CODE_LINK, TableCard, TableToolbar } from "@/features/threats/tabs/TableCard";
import { ROW_STATIC, TD } from "@/features/threats/tabs/table";
import { matchesQuery } from "@/features/threats/tabs/tableRules";
import { ThreatPageBar } from "@/features/threats/ThreatPageBar";
import type { UserRole } from "@/lib/permissions";
import { EMPTY_VALUE } from "@/lib/utils";
import { OBSERVATION_LABELS } from "./config";
import { ObservationDialog } from "./dialogs";
import { ObservationTable } from "./ObservationTable";
import { deterrentBlocked } from "./RollerInventoryPage";
import { crossingSummary, successBySpan } from "./rules";
import { useDeterrent, useRollers } from "./store";
import type { ObservationStatus } from "./types";

const RESULTS: ReadonlyArray<{
  value: ObservationStatus | "all";
  label: string;
}> = [
  { value: "all", label: "Every result" },
  ...(Object.keys(OBSERVATION_LABELS) as ObservationStatus[]).map((value) => ({
    value,
    label: OBSERVATION_LABELS[value],
  })),
];

/** Roller effectiveness from recorded observations. It reports what was seen and claims no cause. */
export function EffectivenessPage({
  events,
  role,
  description,
}: {
  events: FalconEvent[];
  role: UserRole;
  description: string;
}) {
  const rollers = useRollers();
  const { observations } = useDeterrent();
  const [open, setOpen] = useState(false);
  const blocked =
    deterrentBlocked(role) ??
    (rollers.length ? undefined : THREAT_MESSAGES.noRollers);
  const total = crossingSummary(observations);
  const spans = successBySpan(observations, rollers);
  const [result, setResult] = useState<ObservationStatus | "all">("all");
  const [query, setQuery] = useState("");
  const shown = observations.filter((item) => {
    const roller = rollers.find((row) => row.key === item.rollerKey);
    return (
      (result === "all" || item.status === result) &&
      matchesQuery(query, [
        roller?.code,
        roller?.span,
        item.sourceEventId,
        item.note,
        item.by,
      ])
    );
  });
  const record = (variant: "default" | "outline") => (
    <ActionButton
      variant={variant}
      label="Record observation"
      icon={Plus}
      disabledReason={blocked}
      onClick={() => setOpen(true)}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta="Based on recorded observations only, so a small count says little."
        actions={record("default")}
      />
      <MetricStrip
        title="Crossings seen at the rollers"
        description="What was seen, not why: a roller is one of many reasons an animal turns back."
        icon={Eye}
        items={[
          {
            key: "total",
            label: "Observations",
            value: String(total.total),
            caption: "Recorded by operators",
          },
          {
            key: "ok",
            label: "Successful",
            value: String(total.successful),
            caption: "The animal did not cross",
            tone: "online",
          },
          {
            key: "no",
            label: "Unsuccessful",
            value: String(total.unsuccessful),
            caption: "The animal crossed",
            tone: total.unsuccessful ? "critical" : "default",
          },
          {
            key: "rate",
            label: "Success rate",
            value:
              total.successRate === null
                ? EMPTY_VALUE
                : `${total.successRate}%`,
            caption: "Of observations with an outcome",
            info: (
              <p>
                Successful divided by successful and unsuccessful. Observations
                with no outcome yet are left out.
              </p>
            ),
            infoLabel: "success rate",
          },
        ]}
      />
      <TableCard
        title="Success rate per span"
        icon={Cable}
        description="The observations of the rollers on each cable span, counted the same way as the total above."
        label="Success rate per span"
        minWidth="min-w-[640px]"
        heads={[{ label: "Cable span" }, { label: "Rollers" }, { label: "Observations" }, { label: "Successful" }, { label: "Unsuccessful" }, { label: "Success rate" }]}
      >
        {spans.map((row) => (
          <tr key={row.key} className={ROW_STATIC}>
            <td className={TD}>
              {row.cableId ? (
                <Link to={cablePath(row.cableId)} className={`${CODE_LINK} font-mono`}>
                  {row.cableCode} · {row.span}
                </Link>
              ) : (
                <span className="font-mono text-foreground">
                  {row.cableCode} · {row.span}
                </span>
              )}
            </td>
            <td className={`${TD} font-mono tabular-nums text-foreground`}>{row.rollers}</td>
            <td className={`${TD} font-mono tabular-nums text-foreground`}>{row.total}</td>
            <td className={`${TD} font-mono tabular-nums text-status-online`}>{row.successful}</td>
            <td className={`${TD} font-mono tabular-nums ${row.unsuccessful ? "text-destructive" : "text-foreground"}`}>{row.unsuccessful}</td>
            <td className={`${TD} font-mono font-semibold tabular-nums text-foreground`}>{row.successRate === null ? EMPTY_VALUE : `${row.successRate}%`}</td>
          </tr>
        ))}
      </TableCard>
      <Section
        title="Crossing observations"
        icon={Eye}
        description={`${observations.length} ${observations.length === 1 ? "observation" : "observations"}, the latest first.`}
      >
        {observations.length > 0 && (
          <TableToolbar
            count={`${shown.length} of ${observations.length} observations`}
          >
            <SearchField
              label="Search observations"
              placeholder="Roller, event, note or person"
              value={query}
              onChange={setQuery}
            />
            <CardSelect
              label="Result"
              value={result}
              onChange={setResult}
              options={RESULTS}
            />
          </TableToolbar>
        )}
        <ObservationTable
          observations={shown}
          rollers={rollers}
          framed={false}
          emptyMessage={
            observations.length
              ? "No observation matches these filters."
              : undefined
          }
          emptyAction={observations.length ? undefined : record("outline")}
        />
      </Section>
      <ObservationDialog
        open={open}
        onOpenChange={setOpen}
        rollers={rollers}
        rollerKey={null}
        events={events}
      />
    </div>
  );
}
