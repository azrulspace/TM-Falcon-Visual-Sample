/**
 * Sample jobs of the prototype, added to the staging records in development and the demo build only.
 * Staging has two open installations, both on Jalan Manggis; these add other places, inspections and the
 * second team. Rollers are not invented, so every inspection is at a roller of the register. Pure.
 */
import { seededId } from '../assets/mockData.ts';
import type { DeterrentDocument, RollerInspection } from '../deterrent/types.ts';
import type { InstallationRequest, PreventiveDocument, RequestEvent } from '../preventive/types.ts';
import { FIELD_TEAMS } from './config.ts';

const [ALPHA, BETA] = FIELD_TEAMS;
const OPERATOR = 'Operator';

const dayFrom = (now: Date, days: number) => new Date(now.getTime() + 8 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
const hoursBefore = (now: Date, hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();

/** The parts of an event a sample request copies. */
export interface SampleEvent {
  id: string;
  type: string;
  captured: string;
  priority?: string | null;
}

const PLACES = [
  { eventId: 'EVT-1001', lat: 2.9254, lng: 101.4555, reason: 'Monkeys cross here often', due: 0, team: ALPHA },
  { eventId: 'EVT-0693', lat: 2.91862, lng: 101.47212, reason: 'Damage came back after a repair', due: 1, team: ALPHA },
  { eventId: 'EVT-0995', lat: 2.92363, lng: 101.45642, reason: 'Animals cross on this cable', due: 0, team: BETA },
  { eventId: 'EVT-0713', lat: 2.92352, lng: 101.45544, reason: 'The cable has bite marks', due: 3, team: BETA },
] as const;

/** The staging requests with the sample installations before them. A sample whose event is gone is left out. */
export function withSampleRequests(doc: PreventiveDocument, events: readonly SampleEvent[], now: Date): PreventiveDocument {
  const first = doc.requests.length + 1;
  const samples = PLACES.flatMap(({ eventId, lat, lng, reason, due, team }, index): InstallationRequest[] => {
    const event = events.find((item) => item.id === eventId);
    if (!event) return [];
    const level = (['High', 'Medium', 'Low'] as const).find((item) => item === event.priority) ?? null;
    return [
      {
        id: `PPR-${String(first + index).padStart(4, '0')}`,
        threatId: 'animal',
        siteId: 'site-tpg',
        lat,
        lng,
        reason,
        event: { id: event.id, type: event.type, capturedAt: event.captured, device: null, level } satisfies RequestEvent,
        stage: 'Approved',
        requestedBy: OPERATOR,
        requestedAt: hoursBefore(now, 50 + index),
        approvedBy: OPERATOR,
        approvedAt: hoursBefore(now, 26 + index),
        plannedFor: dayFrom(now, due),
        assignedTeam: team,
      },
    ];
  });
  return { ...doc, requests: [...samples.reverse(), ...doc.requests] };
}

/** The staging inspections with two planned ones and one that still needs a date. */
export function withSampleInspections(doc: DeterrentDocument, now: Date): DeterrentDocument {
  const open = { requestedBy: OPERATOR, inspectedAt: null, inspectedBy: null, condition: null, findings: '' };
  const planned = (due: number, team: string) => ({ ...open, status: 'Confirmed' as const, reviewedBy: OPERATOR, reviewedAt: hoursBefore(now, 20), plannedFor: dayFrom(now, due), assignedTeam: team });
  const roller = (code: number) => ({ rollerKey: seededId('protection', code) });
  const samples: RollerInspection[] = [
    { ...open, ...roller(8), id: 'INS-0014', status: 'Requested', reason: 'Check that the repair holds', requestedAt: hoursBefore(now, 5) },
    { ...planned(2, ALPHA), ...roller(7), id: 'INS-0013', reason: 'Animals still seen on the cable', requestedAt: hoursBefore(now, 30) },
    { ...planned(0, ALPHA), ...roller(4), id: 'INS-0012', reason: 'Loose on the cable', requestedAt: hoursBefore(now, 40) },
  ];
  return { ...doc, inspections: [...samples, ...doc.inspections] };
}
