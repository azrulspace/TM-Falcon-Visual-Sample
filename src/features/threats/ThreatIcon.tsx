import { Construction, PawPrint, ShieldAlert, type LucideIcon } from 'lucide-react';
import type { ThreatId } from './types';

/** The icon of each threat, shared by the sidebar, page headers and chips. */
export const THREAT_ICONS: Record<ThreatId, LucideIcon> = {
  animal: PawPrint,
  construction: Construction,
  theft: ShieldAlert,
};

export function ThreatIcon({ threatId, className }: { threatId: ThreatId; className?: string }) {
  const Icon = THREAT_ICONS[threatId];
  return <Icon className={className} strokeWidth={1.5} aria-hidden="true" />;
}
