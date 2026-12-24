/**
 * Pure threat rules (TFV 357): which threat a device, event or case belongs to, and what a role
 * may do per threat. No React, testable. The frontend uses `canThreat`; a backend repeats it on save.
 */
import { DEVICE_THREATS, EARLIER_DEVICE_THREATS, SEED_DEVICES_BY_THREAT, THREAT_TAG_IDS, THREAT_ROLE_GRANTS, THREAT_STRUCTURE, THREATS, THREAT_IDS } from './config.ts';
import type { ThreatDefinition, ThreatFunction, ThreatId, ThreatPageDefinition, ThreatPageId, ThreatSection, ThreatSectionDefinition } from './types.ts';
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

/** The threat a camera watched when the older events were captured. */
export function earlierThreatOfDevice(deviceId: string): ThreatId {
  return EARLIER_DEVICE_THREATS[deviceId] ?? threatOfDevice(deviceId);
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

/** The sections of a threat page, in order. */
export function threatSections(threatId: ThreatId): readonly ThreatSectionDefinition[] {
  return THREAT_STRUCTURE[threatId];
}

/** One section of a threat, or undefined when that threat does not have it. */
export function threatSection(threatId: ThreatId, section: string | undefined): ThreatSectionDefinition | undefined {
  return THREAT_STRUCTURE[threatId].find((item) => item.id === section);
}

/** One page of a section, or undefined. */
export function threatPage(threatId: ThreatId, section: string | undefined, page: string | undefined): ThreatPageDefinition | undefined {
  return threatSection(threatId, section)?.pages.find((item) => item.id === page);
}

/** Whether a page of a threat is open to a role. Locked pages still show in the menu, with a reason. */
export function canOpenPage(role: UserRole, threatId: ThreatId, page: ThreatPageDefinition): boolean {
  return canViewThreat(role, threatId) && canThreat(role, threatId, page.requires);
}

/** The first page a role may open in a section, else the first page. */
export function firstPage(role: UserRole, threatId: ThreatId, section: ThreatSectionDefinition): ThreatPageDefinition {
  return section.pages.find((page) => canOpenPage(role, threatId, page)) ?? section.pages[0];
}

/** Route of a page. */
export const threatPath = (threatId: ThreatId, section: ThreatSection, page?: string) => `/threats/${threatId}/${section}${page ? `/${page}` : ''}`;

/** Route of a page by its id, in whichever section of the threat holds it. The threat itself when it has no such page. */
export function threatPagePath(threatId: ThreatId, pageId: ThreatPageId): string {
  const section = THREAT_STRUCTURE[threatId].find((item) => item.pages.some((page) => page.id === pageId));
  return section ? threatPath(threatId, section.id, pageId) : `/threats/${threatId}`;
}

const hasPage = (threatId: ThreatId, pageId: ThreatPageId) => THREAT_STRUCTURE[threatId].some((item) => item.pages.some((page) => page.id === pageId));

/** Route of the event list of a threat. */
export const eventListPath = (threatId: ThreatId) => threatPagePath(threatId, hasPage(threatId, 'list') ? 'list' : 'events');

/** Whether a threat is grouped by the work of an operator (Patterns, Events, Protection) and has the short header. */
export const usesWorkbench = (threatId: ThreatId) => Boolean(threatSection(threatId, 'patterns'));

/** The open work a group tab names, or nothing when there is none. */
export function groupCount(section: ThreatSection, { pending, openRequests }: { pending: number; openRequests: number }): string | undefined {
  if (section === 'events' && pending) return `${pending} new`;
  if (section === 'protection' && openRequests) return `${openRequests} open`;
  return undefined;
}

/** The page where preventive work of a threat starts from an event, or null when it has none. */
export const preventiveStart = (threatId: ThreatId): 'requests' | 'workflow' | null =>
  hasPage(threatId, 'requests') ? 'requests' : hasPage(threatId, 'workflow') ? 'workflow' : null;

/** Whether work on an event of this threat continues in a case. Animal and rodent events lead to a protection request instead. */
export const usesCases = (threatId: ThreatId | null | undefined) => threatId !== 'animal';

/** Whether a threat tracks its preventive work on a board (Event to workflow). */
export const hasWorkflow = (threatId: ThreatId) => Boolean(threatPage(threatId, 'preventive', 'workflow'));

/** Event to workflow: the threat's workflow items must name the event they come from. */
export const workflowNeedsEvent = (threatId: ThreatId) => Boolean(threatPage(threatId, 'preventive', 'workflow')?.eventRequired);

/** The one camera of a device (AC 8, one camera per device). Devices that are not cameras give null. */
export function cameraOf(device: { type: string; name: string; model: string }): string | null {
  return device.type === 'Camera' ? `${device.name} · ${device.model}` : null;
}

/** The threat of a fixed threat tag, or null for any other tag. */
export function threatOfTag(tagId: string): ThreatId | null {
  return THREAT_IDS.find((id) => THREAT_TAG_IDS[id] === tagId) ?? null;
}
