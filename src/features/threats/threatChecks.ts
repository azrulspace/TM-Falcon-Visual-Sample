/**
 * Threat page checks T1 to T14 for the structure agreed with the developers (Dec 2026), the
 * TFV 357 rules that still apply, and the roller installation flow. Pure: run from Prototype
 * tools ("Run threat checks") and from src/test/threats_invariants.test.ts.
 */
import { navigationConfig } from '../../config/navigation.ts';
import { initialCases } from '../../data/cases.ts';
import { INITIAL_DEVICES_REGISTRY } from '../../data/devicesRegistry.ts';
import { buildEvents, buildStagingEvents } from '../../data/events.ts';
import type { EventCheck } from '../../data/eventChecks.ts';
import { createLocalPreventiveApi, PreventiveError } from '../preventive/localAdapter.ts';
import { availableActions, canTakeAction } from '../preventive/rules.ts';
import { buildPreventiveSeed } from '../preventive/seed.ts';
import { eventsOfThreat, threatAnalytics } from './analytics.ts';
import { THREAT_MESSAGES, THREAT_STRUCTURE } from './config.ts';
import { earlierThreatOfDevice, cameraOf, canOpenPage, canThreat, threatOfDevice, visibleThreats } from './rules.ts';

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
  const preventive = createLocalPreventiveApi({ seed: () => buildPreventiveSeed(now, { theft: ids('theft') }), now: () => now });
  preventive.setActor(role, `${role} (sample)`);
  return preventive;
}

export function runThreatChecks(now: Date = NOW): EventCheck[] {
  const events = [...buildStagingEvents(now), ...buildEvents('demo', now).events];
  return [
    check('T1', 'Sidebar: Threats sits right below Overview with the three threat items', () => {
      const ids = navigationConfig.map((section) => section.id);
      const names = navigationConfig.find((section) => section.id === 'threats')?.items.map((item) => item.label).join(', ');
      if (ids.indexOf('threats') !== ids.indexOf('home') + 1) return `Order is ${ids.join(', ')}`;
      return names === 'Animal and rodent, Construction, Theft and vandalism' ? true : `${names}`;
    }),
    check('T2', 'Animal and rodent: Analysis, Deterrent and Preventive with every page of the agreed structure', () => {
      const want =
        'Analysis: History and patterns, Hotspots, Predictive, Events, Live camera | Deterrent: Protected cables, Installation records, Roller inventory, Effectiveness, Design references | Preventive: Installation requests, Schedule';
      return shape('animal') === want ? true : shape('animal');
    }),
    check('T3', 'Theft and vandalism: Analysis (events and prediction), Deterrent without installation records, Preventive (event to workflow)', () => {
      const want = 'Analysis: Events, Predictive | Deterrent: Deterrent methods | Preventive: Event to workflow';
      return shape('theft') === want ? true : shape('theft');
    }),
    check('T4', 'Construction: only its events and prediction until its structure is defined, with a note saying so', () =>
      shape('construction') === 'Analysis: Events, Predictive' && Boolean(THREAT_MESSAGES.notDefined) ? true : shape('construction')),
    check('T5', 'Assets, Devices, Cases and Configuration are no longer pages of a threat', () => {
      const pages = Object.values(THREAT_STRUCTURE).flatMap((sections) => sections.flatMap((section) => section.pages.map((page) => page.label.toLowerCase())));
      const gone = ['assets', 'devices', 'cases', 'configuration'].filter((name) => pages.includes(name));
      return gone.length ? `Still present: ${gone.join(', ')}` : true;
    }),
    check('T6', 'Each event keeps the threat its device watched when it was captured, and a threat lists only its own events', () => {
      const wrong = events.filter((event) => event.origin !== 'manual' && event.threatId !== threatOfDevice(event.device) && event.threatId !== earlierThreatOfDevice(event.device ?? ''));
      const theft = eventsOfThreat(events, 'theft');
      return !wrong.length && theft.length > 0 && theft.every((event) => event.threatId === 'theft') ? true : `${wrong.length} differ`;
    }),
    check('T7', 'Every device has exactly one threat, and each camera shows one camera on Live camera', () => {
      const noThreat = INITIAL_DEVICES_REGISTRY.filter((device) => !device.threatId).length;
      const cameras = INITIAL_DEVICES_REGISTRY.filter((device) => device.type === 'Camera');
      return !noThreat && cameras.every((device) => cameraOf(device) !== null) ? true : `${noThreat} devices without a threat`;
    }),
    check('T8', 'The event counts of Analysis are observed only; a threat without a published prediction says so', () => {
      const keys = JSON.stringify(Object.keys(threatAnalytics(eventsOfThreat(events, 'animal'), [], now)));
      return !/forecast|predict|projected/i.test(keys) && THREAT_MESSAGES.predictionNotAvailable.startsWith('Not available yet') ? true : keys;
    }),
    check('T9', 'Installation flow roles: Field requests, Operator approves with a date, Admin and Field record', () => {
      const request = { threatId: 'animal' as const, stage: 'Requested' as const };
      const ok =
        canThreat('Field', 'animal', 'preventive.request') &&
        !canThreat('Operator', 'animal', 'preventive.request') &&
        canTakeAction('Operator', request, 'approve') &&
        !canTakeAction('Field', request, 'approve') &&
        canTakeAction('Admin', { ...request, stage: 'Approved' }, 'record') &&
        canTakeAction('Field', { ...request, stage: 'Approved' }, 'record') &&
        !canTakeAction('Operator', { ...request, stage: 'Approved' }, 'record');
      return ok ? true : 'A role can take a step it should not, or cannot take its own';
    }),
    check('T10', 'A step cannot be skipped: a request that is not approved cannot be recorded', () => {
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
    check('T14', 'The seed has the six staging requests, two approved and four completed, and workflow items linked to events', () => {
      const preventive = api('Viewer', events, now).getSnapshot();
      const stages = preventive.requests.map((item) => `${item.id} ${item.stage}`).join(', ');
      const want = 'PPR-0006 Approved, PPR-0005 Completed, PPR-0004 Completed, PPR-0003 Completed, PPR-0002 Approved, PPR-0001 Completed';
      const linked = preventive.workflow.filter((item) => item.sourceEventId && events.some((event) => event.id === item.sourceEventId)).length;
      return stages === want && linked >= 3 ? true : `${stages} / ${linked}`;
    }),
  ];
}

/** The installation flow end to end on an isolated store (asynchronous). */
export async function runInstallationFlowCheck(now: Date = NOW): Promise<EventCheck> {
  const events = buildEvents('demo', now).events;
  const field = api('Field', events, now);
  const label = 'T15: a request goes Requested, Approved, Completed, each by its role, with names and dates';
  try {
    const created = await field.createRequest({
      threatId: 'animal',
      siteId: 'site-tpg',
      reason: 'Monkeys on the span.',
      event: { id: 'EVT-1059', type: 'Person on the ground', capturedAt: now.toISOString(), device: 'DEV-001', level: 'Low', lat: 2.923637, lng: 101.468205 },
    });
    let refused = false;
    try {
      await field.actOnRequest(created.id, 'approve');
    } catch (error) {
      refused = error instanceof PreventiveError && error.code === 'forbidden';
    }
    field.setActor('Operator', 'Operator (sample)');
    const day = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
    await field.actOnRequest(created.id, 'approve', { date: day });
    field.setActor('Admin', 'Admin (sample)');
    const done = await field.actOnRequest(created.id, 'record', { record: { rollerCode: 'ROL-TEST', protectionId: 'protection-test' } });
    const pass = refused && done.stage === 'Completed' && done.approvedBy === 'Operator' && done.plannedFor === day && done.record?.recordedBy === 'Admin';
    return { id: 'T15', label, pass, detail: pass ? 'Pass' : `${refused} ${done.stage} ${done.approvedBy} ${done.record?.recordedBy}` };
  } catch (error) {
    return { id: 'T15', label, pass: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

export async function runAllThreatChecks(now: Date = NOW): Promise<EventCheck[]> {
  return [...runThreatChecks(now), await runInstallationFlowCheck(now)];
}
