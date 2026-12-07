/**
 * Pure threat rules (TFV 357): which threat a device, event or case belongs to, and what a role
 * may do per threat. No React, testable. The frontend uses `canThreat`; a backend repeats it on save.
 */
import { DEVICE_THREATS, SEED_DEVICES_BY_THREAT, THREAT_TAG_IDS, THREAT_ROLE_GRANTS, THREAT_TABS, THREATS, THREAT_IDS, THREAT_MESSAGES } from './config.ts';
import type { ThreatConfiguration, ThreatDefinition, ThreatFunction, ThreatId, ThreatTab } from './types.ts';
import type { UserRole } from '../../lib/permissions.ts';

export const isThreatId = (value: unknown): value is ThreatId => typeof value === 'string' && (THREAT_IDS as readonly string[]).includes(value);

export function threatById(id: ThreatId): ThreatDefinition {
  return THREATS.find((threat) => threat.id === id)!;
}

/** Stable fallback for devices outside the map, so every device still has exactly one threat. */
export function fallbackThreatOf(deviceId: string): ThreatId {
  const sum = [...deviceId].reduce((total, char) => total + char.charCodeAt(0), 0);
  return THREAT_IDS[sum % THREAT_IDS.length];
}

/** The one threat of a device. */
export function threatOfDevice(deviceId: string | null | undefined): ThreatId {
  if (!deviceId) return 'theft';
  return DEVICE_THREATS[deviceId] ?? fallbackThreatOf(deviceId);
}

/**
 * Which threat an activity text points at. Used only by the seed to place an activity on a
 * camera of the right threat; the event itself inherits the threat from its device.
 */
export function threatOfActivity(type: string): ThreatId {
  const text = type.toLowerCase();
  if (/monkey|bird|squirrel|rat\b|rodent|snake|animal/.test(text)) return 'animal';
  if (/excavator|crane|boom lift|digging|machinery|truck|line corridor/.test(text)) return 'construction';
  return 'theft';
}

/** A seed camera for an activity: deterministic, no randomness. */
export function seedDeviceFor(type: string, seq: number): string {
  const devices = SEED_DEVICES_BY_THREAT[threatOfActivity(type)];
  return devices[seq % devices.length];
}

/** Functions a role holds on a threat. */
export function threatFunctions(role: UserRole, threatId: ThreatId): ThreatFunction[] {
  const grants = THREAT_ROLE_GRANTS[role] ?? {};
  return [...new Set([...(grants['*'] ?? []), ...(grants[threatId] ?? [])])];
}

export function canThreat(role: UserRole, threatId: ThreatId, fn: ThreatFunction): boolean {
  return threatFunctions(role, threatId).includes(fn);
}

/** A threat is visible when the role holds any function on it. */
export function canViewThreat(role: UserRole, threatId: ThreatId): boolean {
  return threatFunctions(role, threatId).length > 0;
}

export function visibleThreats(role: UserRole): ThreatDefinition[] {
  return THREATS.filter((threat) => canViewThreat(role, threat.id));
}

/** Threats whose records of one kind a role may open (events.view or cases.view). */
export function threatsWith(role: UserRole, fn: ThreatFunction): ThreatId[] {
  return THREAT_IDS.filter((id) => canThreat(role, id, fn));
}

/** Whether a tab of a threat page is open to a role. Locked tabs still show, with a reason. */
export function canOpenTab(role: UserRole, threatId: ThreatId, tab: ThreatTab): boolean {
  if (!canViewThreat(role, threatId)) return false;
  const requires = THREAT_TABS.find((item) => item.id === tab)?.requires ?? null;
  return requires === null || canThreat(role, threatId, requires);
}

export const isThreatTab = (value: unknown): value is ThreatTab => THREAT_TABS.some((tab) => tab.id === value);

/**
 * Why Configuration cannot be edited, or null when it can. Rules are decided in a separate
 * story, so even an authorised user gets "Not available yet" for now (FR 7 still applies).
 */
export function configureDisabledReason(role: UserRole, threatId: ThreatId, rulesDefined: boolean): string | null {
  if (!canThreat(role, threatId, 'threats.configure')) return THREAT_MESSAGES.configureForbidden;
  if (!rulesDefined) return THREAT_MESSAGES.configureNotAvailable;
  return null;
}

/** Starting configuration: one independent set per threat, no rules yet. */
export function buildThreatConfigurations(): Record<ThreatId, ThreatConfiguration> {
  return Object.fromEntries(THREAT_IDS.map((id) => [id, { threatId: id, rules: [], audit: [] }])) as unknown as Record<ThreatId, ThreatConfiguration>;
}

/**
 * Save a rule change for one threat. Rejects a role without threats.configure (FR 7, AC 6),
 * writes an audit entry with the previous and new value (FR 8) and leaves other threats alone (AC 7).
 */
export function saveThreatRule(
  configs: Record<ThreatId, ThreatConfiguration>,
  input: { threatId: ThreatId; ruleId: string; value: string },
  actor: { name: string; role: UserRole },
  at: string,
): { ok: true; configs: Record<ThreatId, ThreatConfiguration> } | { ok: false; error: string } {
  if (!canThreat(actor.role, input.threatId, 'threats.configure')) return { ok: false, error: THREAT_MESSAGES.configureForbidden };
  const current = configs[input.threatId];
  const rule = current.rules.find((item) => item.id === input.ruleId);
  if (!rule) return { ok: false, error: 'This rule does not exist.' };
  const next: ThreatConfiguration = {
    ...current,
    rules: current.rules.map((item) => (item.id === input.ruleId ? { ...item, value: input.value } : item)),
    audit: [
      { id: `audit_${current.audit.length + 1}`, threatId: input.threatId, ruleId: input.ruleId, before: rule.value, after: input.value, by: actor.name, at },
      ...current.audit,
    ],
  };
  return { ok: true, configs: { ...configs, [input.threatId]: next } };
}

/** The one camera of a device (AC 8, one camera per device). Devices that are not cameras give null. */
export function cameraOf(device: { type: string; name: string; model: string }): string | null {
  return device.type === 'Camera' ? `${device.name} · ${device.model}` : null;
}

/** The threat of a fixed threat tag, or null for any other tag. */
export function threatOfTag(tagId: string): ThreatId | null {
  return THREAT_IDS.find((id) => THREAT_TAG_IDS[id] === tagId) ?? null;
}
