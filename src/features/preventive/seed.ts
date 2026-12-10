/**
 * Seed preventive work, relative to the load time: one installation request at each step and a
 * few workflow items started from events. Event ids come from the event seed.
 */
import { PREVENTIVE_CFG } from './config.ts';
import type { PreventiveDocument } from './types.ts';

const OPERATOR = 'Operator (sample)';
const FIELD = 'Field (sample)';
const ADMIN = 'Admin (sample)';

export function buildPreventiveSeed(now: Date, eventIds: { animal: string[]; theft: string[] }): PreventiveDocument {
  const at = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3_600_000).toISOString();
  const day = (daysAhead: number) => new Date(now.getTime() + 8 * 3_600_000 + daysAhead * 86_400_000).toISOString().slice(0, 10);
  const animal = (index: number) => eventIds.animal[index] ?? null;
  const theft = (index: number) => eventIds.theft[index] ?? null;
  return {
    schemaVersion: PREVENTIVE_CFG.schemaVersion,
    revision: 1,
    requests: [
      {
        id: 'REQ-0001', threatId: 'animal', siteId: 'site-tpg', cableCode: 'TPG_C001A_FD2', lat: null, lng: null,
        reason: 'Monkeys cross this span every morning to reach the trees behind the houses.', sourceEventId: animal(0),
        stage: 'Requested', requestedBy: FIELD, requestedAt: at(5),
        history: [{ at: at(5), by: FIELD, action: 'Requested the installation' }],
      },
      {
        id: 'REQ-0002', threatId: 'animal', siteId: 'site-tpg', cableCode: 'TPG_C001A_FD3', lat: null, lng: null,
        reason: 'Repeated monkey events on the span next to the school.', sourceEventId: animal(1),
        stage: 'Approved', requestedBy: FIELD, requestedAt: at(30), approvedBy: OPERATOR, approvedAt: at(26),
        history: [
          { at: at(26), by: OPERATOR, action: 'Approved the installation' },
          { at: at(30), by: FIELD, action: 'Requested the installation' },
        ],
      },
      {
        id: 'REQ-0003', threatId: 'animal', siteId: 'site-tpg', cableCode: 'TPG_C001A_FD4', lat: null, lng: null,
        reason: 'Birds and monkeys rest on the cable near the pole top.', sourceEventId: animal(2),
        stage: 'Scheduled', requestedBy: FIELD, requestedAt: at(72), approvedBy: OPERATOR, approvedAt: at(70), scheduledFor: day(2), scheduledBy: OPERATOR,
        history: [
          { at: at(69), by: OPERATOR, action: 'Arranged the installation date', note: day(2) },
          { at: at(70), by: OPERATOR, action: 'Approved the installation' },
          { at: at(72), by: FIELD, action: 'Requested the installation' },
        ],
      },
      {
        id: 'REQ-0004', threatId: 'animal', siteId: 'site-tpg', cableCode: 'TPG_C001A_FD1', lat: null, lng: null,
        reason: 'A monkey damaged the cable cover on this span last month.', sourceEventId: null,
        stage: 'Completed', requestedBy: FIELD, requestedAt: at(240), approvedBy: OPERATOR, approvedAt: at(236), scheduledFor: day(-7), scheduledBy: OPERATOR,
        record: { rollerCode: '', protectionId: null, lengthM: 6, installedAt: day(-7), note: 'Six rollers fitted on both sides of the pole.', recordedBy: ADMIN, recordedAt: at(160) },
        completedBy: OPERATOR, completedAt: at(150),
        history: [
          { at: at(150), by: OPERATOR, action: 'Completed the installation' },
          { at: at(160), by: ADMIN, action: 'Inserted the installation record', note: '6 m installed' },
          { at: at(235), by: OPERATOR, action: 'Arranged the installation date', note: day(-7) },
          { at: at(236), by: OPERATOR, action: 'Approved the installation' },
          { at: at(240), by: FIELD, action: 'Requested the installation' },
        ],
      },
    ],
    workflow: [
      {
        id: 'WF-0001', threatId: 'animal', kind: 'other', title: 'Trim the tree branches the monkeys use to reach the cable', sourceEventId: animal(0),
        stage: 'To do', assignee: 'Field Team Alpha', dueDate: day(3), note: '', createdBy: OPERATOR, createdAt: at(4),
        history: [{ at: at(4), by: OPERATOR, action: 'Started from the event' }],
      },
      {
        id: 'WF-0002', threatId: 'animal', kind: 'inspection', title: 'Check the cable cover for bite marks', sourceEventId: animal(3),
        stage: 'In progress', assignee: 'Field Team Beta', dueDate: day(1), note: 'Bring spare covers.', createdBy: OPERATOR, createdAt: at(28),
        history: [
          { at: at(20), by: FIELD, action: 'Moved to In progress' },
          { at: at(28), by: OPERATOR, action: 'Started from the event' },
        ],
      },
      {
        id: 'WF-0006', threatId: 'animal', kind: 'maintenance', rollerKey: 'REQ-0004', title: 'Tighten the loose rollers on span TPG_C001A_FD1', sourceEventId: null,
        stage: 'To do', assignee: 'Field Team Beta', dueDate: day(2), note: 'Two rollers move on the cable.', createdBy: OPERATOR, createdAt: at(20),
        history: [{ at: at(20), by: OPERATOR, action: 'Created' }],
      },
      {
        id: 'WF-0003', threatId: 'theft', title: 'Patrol the poles near the fence line at night', sourceEventId: theft(0),
        stage: 'To do', assignee: 'Field Team Alpha', dueDate: day(1), note: '', createdBy: OPERATOR, createdAt: at(2),
        history: [{ at: at(2), by: OPERATOR, action: 'Started from the event' }],
      },
      {
        id: 'WF-0004', threatId: 'theft', title: 'Fit an anti climb guard on the pole', sourceEventId: theft(1),
        stage: 'In progress', assignee: 'Field Team Beta', dueDate: day(4), note: '', createdBy: OPERATOR, createdAt: at(50),
        history: [
          { at: at(30), by: OPERATOR, action: 'Moved to In progress' },
          { at: at(50), by: OPERATOR, action: 'Started from the event' },
        ],
      },
      {
        id: 'WF-0005', threatId: 'theft', title: 'Report the cut cable to the police', sourceEventId: theft(2),
        stage: 'Done', assignee: 'Field Team Alpha', dueDate: day(-2), note: 'Report number kept on file.', createdBy: OPERATOR, createdAt: at(120),
        history: [
          { at: at(90), by: OPERATOR, action: 'Moved to Done' },
          { at: at(120), by: OPERATOR, action: 'Started from the event' },
        ],
      },
    ],
  };
}
