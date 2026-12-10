/**
 * Threat page checks T1 to T14 for the structure agreed with the developers (Dec 2026), the
 * TFV 357 rules that still apply, and the roller installation flow. Pure: run from Prototype
 * tools ("Run threat checks") and from src/test/threats_invariants.test.ts.
 */
import { navigationConfig } from '../../config/navigation.ts';
import { initialCases } from '../../data/cases.ts';
import { INITIAL_DEVICES_REGISTRY } from '../../data/devicesRegistry.ts';
import { buildEvents } from '../../data/events.ts';
import type { EventCheck } from '../../data/eventChecks.ts';
import { createLocalPreventiveApi, PreventiveError } from '../preventive/localAdapter.ts';
import { availableActions, canTakeAction } from '../preventive/rules.ts';
import { buildPreventiveSeed } from '../preventive/seed.ts';
import { eventsOfThreat, threatAnalytics } from './analytics.ts';
import { THREAT_MESSAGES, THREAT_STRUCTURE } from './config.ts';
import { cameraOf, canOpenPage, canThreat, threatOfDevice, visibleThreats } from './rules.ts';

const NOW = new Date('2026-12-02T09:35:00+08:00');

function check(id: string, label: string, run: () => string | true): EventCheck {
  try {
    const result = run();
    return { id, label, pass: result === true, detail: result === true ? 'Pass' : result };
  } catch (error) {
    return { id, label, pass: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

const shape = (threat: keyof typeof THREAT_STRUCTURE) => THREAT_STRUCTURE[threat].map((section) => `${section.label}: ${section.pages.map((page) => page.label).join(', ')}`).join(' | ');

/** A fresh preventive API on the seed, for one role. */
function api(role: 'Admin' | 'Operator' | 'Field' | 'Viewer', events: ReturnType<typeof buildEvents>['events'], now: Date) {
  const ids = (threat: string) => events.filter((event) => event.threatId === threat).map((event) => event.id);
  const preventive = createLocalPreventiveApi({ seed: () => buildPreventiveSeed(now, { animal: ids('animal'), theft: ids('theft') }), now: () => now });
  preventive.setActor(role, `${role} (sample)`);
  return preventive;
}

export function runThreatChecks(now: Date = NOW): EventCheck[] {
  const events = buildEvents('demo', now).events;
  return [
    check('T1', 'Sidebar: Threats sits right below Overview with the three threat items', () => {
      const ids = navigationConfig.map((section) => section.id);
      const names = navigationConfig.find((section) => section.id === 'threats')?.items.map((item) => item.label).join(', ');
      if (ids.indexOf('threats') !== ids.indexOf('home') + 1) return `Order is ${ids.join(', ')}`;
      return names === 'Animal and rodent, Construction, Theft and vandalism' ? true : `${names}`;
    }),
    check('T2', 'Animal and rodent: Analysis, Deterrent and Preventive with every page of the agreed structure', () => {
      const want =
        'Analysis: Live camera, Events, History and patterns, Behaviour, Hotspots | Deterrent: Roller inventory, Installation records, Protected cables, Effectiveness, Design references | Preventive: Installation requests, Schedule, Inspections and maintenance, Action history';
      return shape('animal') === want ? true : shape('animal');
    }),
    check('T3', 'Theft and vandalism: Analysis (events), Deterrent without installation records, Preventive (event to workflow)', () => {
      const want = 'Analysis: Events | Deterrent: Deterrent methods | Preventive: Event to workflow';
      return shape('theft') === want ? true : shape('theft');
    }),
    check('T4', 'Construction: only its events until its structure is defined, with a note saying so', () =>
      shape('construction') === 'Analysis: Events' && Boolean(THREAT_MESSAGES.notDefined) ? true : shape('construction')),
    check('T5', 'Assets, Devices, Cases and Configuration are no longer pages of a threat', () => {
      const pages = Object.values(THREAT_STRUCTURE).flatMap((sections) => sections.flatMap((section) => section.pages.map((page) => page.label.toLowerCase())));
      const gone = ['assets', 'devices', 'cases', 'configuration'].filter((name) => pages.includes(name));
      return gone.length ? `Still present: ${gone.join(', ')}` : true;
    }),
    check('T6', 'Each event keeps the threat of its device on the record, and a threat lists only its own events', () => {
      const wrong = events.filter((event) => event.origin !== 'manual' && event.threatId !== threatOfDevice(event.device));
      const theft = eventsOfThreat(events, 'theft');
      return !wrong.length && theft.length > 0 && theft.every((event) => event.threatId === 'theft') ? true : `${wrong.length} differ`;
    }),
    check('T7', 'Every device has exactly one threat, and each camera shows one camera on Live camera', () => {
      const noThreat = INITIAL_DEVICES_REGISTRY.filter((device) => !device.threatId).length;
      const cameras = INITIAL_DEVICES_REGISTRY.filter((device) => device.type === 'Camera');
      return !noThreat && cameras.every((device) => cameraOf(device) !== null) ? true : `${noThreat} devices without a threat`;
    }),
    check('T8', 'Analysis holds observed counts only; the prediction slot says it is not available yet', () => {
      const keys = JSON.stringify(Object.keys(threatAnalytics(eventsOfThreat(events, 'animal'), [], now)));
      return !/forecast|predict|projected/i.test(keys) && THREAT_MESSAGES.predictionNotAvailable.startsWith('Not available yet') ? true : keys;
    }),
    check('T9', 'Installation flow roles: Field requests, Operator approves and schedules, Admin records', () => {
      const request = { threatId: 'animal' as const, stage: 'Requested' as const };
      const ok =
        canThreat('Field', 'animal', 'preventive.request') &&
        !canThreat('Operator', 'animal', 'preventive.request') &&
        canTakeAction('Operator', request, 'approve') &&
        !canTakeAction('Field', request, 'approve') &&
        canTakeAction('Operator', { ...request, stage: 'Approved' }, 'schedule') &&
        canTakeAction('Admin', { ...request, stage: 'Scheduled' }, 'record') &&
        !canTakeAction('Operator', { ...request, stage: 'Scheduled' }, 'record');
      return ok ? true : 'A role can take a step it should not, or cannot take its own';
    }),
    check('T10', 'A step cannot be skipped: recording a request that is not scheduled is rejected', () => {
      const actions = availableActions('Admin', { threatId: 'animal', stage: 'Requested' });
      return actions.join(',') === 'approve,reject' ? true : actions.join(',');
    }),
    check('T11', 'Field sees Animal and rodent and Theft and vandalism only; on Theft, only events open', () => {
      const ids = visibleThreats('Field').map((threat) => threat.id).join(',');
      const theftPages = THREAT_STRUCTURE.theft.flatMap((section) => section.pages).filter((page) => canOpenPage('Field', 'theft', page)).map((page) => page.id);
      return ids === 'animal,theft' && theftPages.join(',') === 'events' ? true : `${ids} / ${theftPages.join(',')}`;
    }),
    check('T12', 'Cases still inherit the threat of their source event (the case module stays for TFV 358)', () => {
      const wrong = initialCases.filter((item) => item.threatId !== events.find((event) => event.id === item.sourceEventId)?.threatId);
      return wrong.length ? `${wrong.length} cases differ` : true;
    }),
    check('T13', 'Empty pages have a message', () =>
      [THREAT_MESSAGES.noEvents, THREAT_MESSAGES.noCameras, THREAT_MESSAGES.noInstallations, THREAT_MESSAGES.noMethods, THREAT_MESSAGES.noRequests, THREAT_MESSAGES.noWorkflow].every(Boolean) ? true : 'A message is missing'),
    check('T14', 'The seed has one installation request at each step and workflow items linked to events', () => {
      const preventive = api('Viewer', events, now).getSnapshot();
      const stages = new Set(preventive.requests.map((item) => item.stage));
      const linked = preventive.workflow.filter((item) => item.sourceEventId && events.some((event) => event.id === item.sourceEventId)).length;
      return ['Requested', 'Approved', 'Scheduled', 'Completed'].every((stage) => stages.has(stage as never)) && linked >= 4 ? true : `${[...stages].join(',')} / ${linked}`;
    }),
  ];
}

/** The installation flow end to end on an isolated store (asynchronous). */
export async function runInstallationFlowCheck(now: Date = NOW): Promise<EventCheck> {
  const events = buildEvents('demo', now).events;
  const field = api('Field', events, now);
  const label = 'T15: a request goes Requested, Approved, Scheduled, Recorded, Completed, each by its role, with history';
  try {
    const created = await field.createRequest({ threatId: 'animal', siteId: 'site-tpg', cableCode: 'TPG_C001A_FD5', lat: null, lng: null, reason: 'Monkeys on the span.', sourceEventId: null });
    let refused = false;
    try {
      await field.actOnRequest(created.id, 'approve');
    } catch (error) {
      refused = error instanceof PreventiveError && error.code === 'forbidden';
    }
    field.setActor('Operator', 'Operator (sample)');
    await field.actOnRequest(created.id, 'approve');
    const day = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
    await field.actOnRequest(created.id, 'schedule', { date: day });
    field.setActor('Admin', 'Admin (sample)');
    await field.actOnRequest(created.id, 'record', { record: { rollerCode: 'ROL-TEST', protectionId: null, lengthM: 4, installedAt: day, note: '' } });
    const done = await field.actOnRequest(created.id, 'complete');
    const pass = refused && done.stage === 'Completed' && done.history.length === 5 && done.record?.recordedBy === 'Admin (sample)';
    return { id: 'T15', label, pass, detail: pass ? 'Pass' : `${refused} ${done.stage} ${done.history.length}` };
  } catch (error) {
    return { id: 'T15', label, pass: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

export async function runAllThreatChecks(now: Date = NOW): Promise<EventCheck[]> {
  return [...runThreatChecks(now), await runInstallationFlowCheck(now)];
}
