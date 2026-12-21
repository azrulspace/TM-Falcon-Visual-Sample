/**
 * Seed preventive work. The six protection requests are the ones staging lists (17 Dec 2026), with
 * its dates. Staging gives no field team, so they go to the first sample team. The workflow items of Theft and vandalism stay relative to the load time.
 */
import { SNAPSHOT_PLACES } from '../../data/stagingAnimalEvents.ts';
import { protectionCode, seededId } from '../assets/mockData.ts';
import { FIELD_TEAMS } from '../field/config.ts';
import { PREVENTIVE_CFG } from './config.ts';
import type { InstallationRequest, PreventiveDocument } from './types.ts';

const OPERATOR = 'Operator (sample)';
const ADMIN = 'Admin';

const myt = (day: string, time: string) => `2026-12-${day}T${time}:00+08:00`;

/** One staging request. Every event is a low risk "Person on the ground" of camera DEV-001. */
function request(
  number: number,
  eventId: string,
  captured: string,
  reason: string,
  requested: string,
  approved: string,
  plannedFor: string,
  installed?: { roller: number; at: string },
): InstallationRequest {
  return {
    id: `PPR-${String(number).padStart(4, '0')}`,
    threatId: 'animal',
    siteId: 'site-tpg',
    ...SNAPSHOT_PLACES.jalanManggis,
    reason,
    event: { id: eventId, type: 'Person on the ground', capturedAt: captured, device: 'DEV-001', level: 'Low' },
    stage: installed ? 'Completed' : 'Approved',
    requestedBy: ADMIN,
    requestedAt: requested,
    approvedBy: ADMIN,
    approvedAt: approved,
    plannedFor,
    assignedTeam: FIELD_TEAMS[0],
    ...(installed ? { record: { rollerCode: protectionCode('ROL', installed.roller), protectionId: seededId('protection', installed.roller), recordedBy: ADMIN, recordedAt: installed.at } } : {}),
  };
}

export function buildPreventiveSeed(now: Date, eventIds: { theft: string[] }): PreventiveDocument {
  const at = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3_600_000).toISOString();
  const day = (daysAhead: number) => new Date(now.getTime() + 8 * 3_600_000 + daysAhead * 86_400_000).toISOString().slice(0, 10);
  const theft = (index: number) => eventIds.theft[index] ?? null;
  return {
    schemaVersion: PREVENTIVE_CFG.schemaVersion,
    revision: 1,
    requests: [
      request(6, 'EVT-1059', myt('16', '10:33'), 'Test Demo', myt('16', '16:42'), myt('16', '16:43'), '2026-12-17'),
      request(5, 'EVT-1004', myt('15', '12:57'), 'Too many monkey here', myt('15', '15:08'), myt('15', '15:09'), '2026-12-17', { roller: 8, at: myt('15', '15:20') }),
      request(4, 'EVT-0991', myt('15', '07:45'), 'Too many monkey here', myt('15', '09:55'), myt('15', '09:57'), '2026-12-17', { roller: 7, at: myt('15', '10:12') }),
      request(3, 'EVT-0951', myt('14', '12:00'), 'test', myt('14', '15:30'), myt('14', '15:31'), '2026-12-30', { roller: 6, at: myt('14', '15:38') }),
      request(2, 'EVT-0678', myt('08', '13:41'), 'banyak monyet', myt('08', '14:30'), myt('08', '14:31'), '2026-12-09'),
      request(1, 'EVT-0677', myt('08', '13:39'), 'Too many monkey', myt('08', '14:25'), myt('08', '14:25'), '2026-12-09', { roller: 5, at: myt('08', '14:26') }),
    ],
    workflow: [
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
