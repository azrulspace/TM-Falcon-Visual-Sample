/**
 * Threat page checks T1 to T12, one per acceptance criterion of TFV 357, plus T13 for the
 * permission example from the review. Pure: run from Prototype tools ("Run threat checks") and
 * from src/test/threats_invariants.test.ts.
 */
import { navigationConfig } from '../../config/navigation.ts';
import { initialCases } from '../../data/cases.ts';
import { INITIAL_DEVICES_REGISTRY } from '../../data/devicesRegistry.ts';
import { buildEvents, findEventByRouteId } from '../../data/events.ts';
import type { EventCheck } from '../../data/eventChecks.ts';
import { casesOfThreat, eventsOfThreat, threatAnalytics } from './analytics.ts';
import { THREAT_MESSAGES, THREAT_TABS, THREATS } from './config.ts';
import { buildThreatConfigurations, cameraOf, canOpenTab, configureDisabledReason, saveThreatRule, threatOfDevice, visibleThreats } from './rules.ts';
import type { ThreatConfiguration, ThreatId } from './types.ts';

const NOW = new Date('2026-12-02T09:35:00+08:00');

function check(id: string, label: string, run: () => string | true): EventCheck {
  try {
    const result = run();
    return { id, label, pass: result === true, detail: result === true ? 'Pass' : result };
  } catch (error) {
    return { id, label, pass: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

/** A configuration with one sample rule per threat, so a save can be checked before rules exist. */
function sampleConfigs(): Record<ThreatId, ThreatConfiguration> {
  const configs = buildThreatConfigurations();
  for (const threat of THREATS) configs[threat.id] = { ...configs[threat.id], rules: [{ id: 'min_confidence', label: 'Minimum confidence', value: '0.6' }] };
  return configs;
}

export function runThreatChecks(now: Date = NOW): EventCheck[] {
  const events = buildEvents('demo', now).events;
  const admin = { name: 'Admin (sample)', role: 'Admin' as const };
  const viewer = { name: 'Viewer (sample)', role: 'Viewer' as const };

  return [
    check('T1', 'AC 1: Threats sits right below Overview with the three threat items', () => {
      const ids = navigationConfig.map((section) => section.id);
      const threats = navigationConfig.find((section) => section.id === 'threats');
      if (ids.indexOf('threats') !== ids.indexOf('home') + 1) return `Order is ${ids.join(', ')}`;
      if (navigationConfig[ids.indexOf('home')].items[0]?.id !== 'overview') return 'Overview is not first';
      const names = threats?.items.map((item) => item.label).join(', ');
      return names === 'Animal and rodent, Construction, Theft and vandalism' ? true : `${names}`;
    }),
    check('T2', 'AC 2: the Theft page has the seven tabs in order and its menu item matches the route', () => {
      const tabs = THREAT_TABS.map((tab) => tab.label).join(', ');
      const item = navigationConfig.flatMap((section) => section.items).find((entry) => entry.threatId === 'theft');
      if (tabs !== 'Analytics, Configuration, Assets, Devices, Protections, Events, Cases') return tabs;
      return item?.route === '/threats/theft' && item.activePrefixes?.includes('/threats/theft') ? true : 'Menu item route differs';
    }),
    check('T3', 'AC 3: each event keeps the threat of its device, and a threat lists only its own records', () => {
      const wrong = events.filter((event) => event.threatId !== threatOfDevice(event.device));
      if (wrong.length) return `${wrong.length} events differ from their device`;
      const theft = eventsOfThreat(events, 'theft');
      return theft.length > 0 && theft.every((event) => event.threatId === 'theft') ? true : 'Theft list mixes threats';
    }),
    check('T4', 'AC 4: an authorised save keeps the rule and writes the audit entry', () => {
      const result = saveThreatRule(sampleConfigs(), { threatId: 'theft', ruleId: 'min_confidence', value: '0.8' }, admin, now.toISOString());
      if (!result.ok) return result.error;
      const entry = result.configs.theft.audit[0];
      return result.configs.theft.rules[0].value === '0.8' && entry.before === '0.6' && entry.after === '0.8' && entry.by === admin.name && entry.at ? true : JSON.stringify(entry);
    }),
    check('T5', 'AC 5: without threats.configure, Configuration is read only', () => {
      const reason = configureDisabledReason('Viewer', 'theft', true);
      return reason === THREAT_MESSAGES.configureForbidden ? true : `${reason}`;
    }),
    check('T6', 'AC 6: a save sent directly without the permission is rejected', () => {
      const result = saveThreatRule(sampleConfigs(), { threatId: 'theft', ruleId: 'min_confidence', value: '0.1' }, viewer, now.toISOString());
      return !result.ok && result.error === THREAT_MESSAGES.configureForbidden ? true : 'Save was accepted';
    }),
    check('T7', 'AC 7: a rule changed for Theft leaves the other threats unchanged', () => {
      const before = sampleConfigs();
      const result = saveThreatRule(before, { threatId: 'theft', ruleId: 'min_confidence', value: '0.9' }, admin, now.toISOString());
      if (!result.ok) return result.error;
      const same = (id: ThreatId) => JSON.stringify(result.configs[id]) === JSON.stringify(before[id]);
      return same('animal') && same('construction') ? true : 'Another threat changed';
    }),
    check('T8', 'AC 8: every device has exactly one threat and each camera device shows one camera', () => {
      const noThreat = INITIAL_DEVICES_REGISTRY.filter((device) => !device.threatId);
      if (noThreat.length) return `${noThreat.length} devices without a threat`;
      const cameras = INITIAL_DEVICES_REGISTRY.filter((device) => device.type === 'Camera');
      return cameras.every((device) => cameraOf(device) !== null) ? true : 'A camera device has no camera';
    }),
    check('T9', 'AC 9: the Events tab lists only that threat and a row opens the normal event detail', () => {
      const animal = eventsOfThreat(events, 'animal');
      const first = animal[0];
      if (!first) return 'No animal events';
      return findEventByRouteId(events, first.uuid)?.id === first.id && animal.every((event) => event.threatId === 'animal') ? true : 'Route or filter differs';
    }),
    check('T10', 'AC 10: the Cases tab lists only cases of that threat, inherited from the source event', () => {
      const wrong = initialCases.filter((item) => item.threatId !== events.find((event) => event.id === item.sourceEventId)?.threatId);
      if (wrong.length) return `${wrong.length} cases differ from their source event`;
      return casesOfThreat(initialCases, 'animal').every((item) => item.threatId === 'animal') ? true : 'Animal cases mix threats';
    }),
    check('T11', 'AC 11: a tab with no data has an empty state message', () => {
      const empty = THREATS.filter((threat) => casesOfThreat(initialCases, threat.id).length === 0);
      const messages = [THREAT_MESSAGES.noCases, THREAT_MESSAGES.noEvents, THREAT_MESSAGES.noDevices, THREAT_MESSAGES.noProtections, THREAT_MESSAGES.noAssets];
      return messages.every(Boolean) && empty.length > 0 ? true : 'No empty tab to show, or a message is missing';
    }),
    check('T12', 'AC 12: Analytics holds observed counts only, no forecast or predicted values', () => {
      const data = threatAnalytics(eventsOfThreat(events, 'theft'), casesOfThreat(initialCases, 'theft'), now);
      const keys = JSON.stringify(Object.keys(data));
      if (/forecast|predict|projected|expected/i.test(keys)) return keys;
      return data.perDay.every((day) => day.daysAgo >= 0) ? true : 'A future day is present';
    }),
    check('T13', 'Review: Field manages Animal and rodent cases but only views Theft and vandalism events', () => {
      const names = visibleThreats('Field').map((threat) => threat.id).join(',');
      if (names !== 'animal,theft') return names;
      const ok = canOpenTab('Field', 'animal', 'cases') && canOpenTab('Field', 'theft', 'events') && !canOpenTab('Field', 'theft', 'cases');
      return ok ? true : 'Tab access differs';
    }),
  ];
}
