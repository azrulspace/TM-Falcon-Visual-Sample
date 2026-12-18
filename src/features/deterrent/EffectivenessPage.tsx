import { useState } from "react";
import { Eye, Plus } from "lucide-react";
import type { FalconEvent } from "@/data/events";
import { ActionButton } from "@/features/threats/ActionButton";
import { THREAT_MESSAGES } from "@/features/threats/config";
import { MetricStrip } from "@/components/common/Bento";
import { Section } from "@/features/threats/tabs/Section";
import { ThreatPageBar } from "@/features/threats/ThreatPageBar";
import type { UserRole } from "@/lib/permissions";
import { EMPTY_VALUE } from "@/lib/utils";
import { ObservationDialog } from "./dialogs";
import { ObservationTable } from "./ObservationTable";
import { deterrentBlocked } from "./RollerInventoryPage";
import { crossingSummary } from "./rules";
import { useDeterrent, useRollers } from "./store";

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

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta="Based on recorded observations only, so a small count says little."
        actions={
          <ActionButton
            label="Record observation"
            icon={Plus}
            disabledReason={blocked}
            onClick={() => setOpen(true)}
          />
        }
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
      <Section
        title="Crossing observations"
        icon={Eye}
        description={`${observations.length} ${observations.length === 1 ? "observation" : "observations"}, the latest first.`}
      >
        <ObservationTable
          observations={observations}
          rollers={rollers}
          framed={false}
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
