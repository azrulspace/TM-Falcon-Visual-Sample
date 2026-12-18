/**
 * Seed roller records, with the dates staging shows (17 Dec 2026). The inspections of ROL 0004 and
 * ROL 0005 are the ones on their staging pages; those of the other three rollers give the condition
 * and date of the staging inventory, with sample reasons. Staging has no observation records yet.
 */
import { seededId } from '../assets/mockData.ts';
import { DETERRENT_CFG, INSTALLED_REASON } from './config.ts';
import type { DeterrentDocument, RollerCondition, RollerInspection } from './types.ts';

const rollerKey = (number: number) => seededId('protection', number);

function inspection(number: number, roller: number, reason: string, requestedAt: string, inspectedAt: string, condition: RollerCondition, findings: string): RollerInspection {
  return {
    id: `INS-${String(number).padStart(4, '0')}`,
    rollerKey: rollerKey(roller),
    status: 'Completed',
    reason,
    requestedBy: 'Admin',
    requestedAt: `2026-12-${requestedAt}:00+08:00`,
    inspectedAt,
    inspectedBy: 'Admin',
    condition,
    findings,
  };
}

export function buildDeterrentSeed(): DeterrentDocument {
  return {
    schemaVersion: DETERRENT_CFG.schemaVersion,
    revision: 1,
    inspections: [
      inspection(11, 8, 'test', '15T16:05', '2026-12-15', 'Under repair', 'Loose on the cable.'),
      inspection(10, 8, INSTALLED_REASON, '15T15:20', '2026-12-15', 'Good', 'Installed.'),
      inspection(9, 7, INSTALLED_REASON, '15T10:12', '2026-12-15', 'Good', 'Installed.'),
      inspection(8, 5, 'test', '14T15:40', '2026-12-14', 'Under repair', 'aaa'),
      inspection(7, 6, INSTALLED_REASON, '14T15:38', '2026-12-14', 'Good', 'Installed.'),
      inspection(6, 5, 'need to checkj the battry health', '08T14:26', '2026-12-08', 'Good', 'nothiong broken'),
      inspection(5, 5, INSTALLED_REASON, '08T14:26', '2026-12-08', 'Good', 'Installed.'),
      inspection(4, 4, INSTALLED_REASON, '01T09:23', '2026-11-30', 'Good', 'Installed.'),
    ],
    observations: [],
    rollerStatus: { [rollerKey(5)]: 'successful' },
  };
}
