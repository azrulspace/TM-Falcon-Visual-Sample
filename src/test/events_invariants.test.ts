import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEvents } from '../data/events.ts';
import { runEventChecks } from '../data/eventChecks.ts';
import { generateEventSeed } from '../data/eventSeed.ts';
import { ATTRIBUTE_LIMITS } from '../data/eventAiRules.ts';
import { readFileSync } from 'node:fs';

const NOW = new Date('2026-12-02T09:35:00+08:00');

for (const result of runEventChecks(NOW)) {
  test(`${result.id}: ${result.label}`, () => {
    assert.equal(result.detail, 'Pass');
  });
}

test('seed is deterministic and keeps the Edge limits', () => {
  for (const profile of ['demo', 'staging'] as const) {
    const a = generateEventSeed(profile, NOW);
    const b = generateEventSeed(profile, NOW);
    assert.deepEqual(a, b);
    for (const event of a.events) {
      const keys = Object.keys(event.attributes);
      assert.ok(keys.length <= ATTRIBUTE_LIMITS.maxKeys);
      assert.ok(keys.filter((key) => key.startsWith('ai.')).length <= ATTRIBUTE_LIMITS.maxAiKeys);
      assert.ok(Object.values(event.attributes).every((value) => value.length <= ATTRIBUTE_LIMITS.maxValueLength));
      assert.ok(event.type.length <= ATTRIBUTE_LIMITS.maxTypeLength);
      // Old events are never backfilled.
      if (event.minutesAgo > 9 * 1440) assert.equal(keys.some((key) => key.startsWith('ai.')), false, event.code);
    }
  }
});

test('codes run from EVT 0554 to EVT 0246 and every uuid is unique', () => {
  const { events } = buildEvents('staging', NOW);
  assert.equal(events[0].id, 'EVT-0554');
  assert.equal(events.at(-1)!.id, 'EVT-0246');
  assert.equal(new Set(events.map((e) => e.uuid)).size, 309);
  assert.equal(events[0].uuid, 'bf2504f1-18ec-478a-8708-9b3a0975bd0a');
});

test('E9: the inbox has no Priority column, filter or card', () => {
  for (const file of ['src/components/events/InboxToolbar.tsx', 'src/components/events/SummaryStrip.tsx', 'src/pages/Events.tsx']) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /label="Priority"|'Priority'|High & Critical priority|>Priority</, file);
  }
  assert.doesNotMatch(readFileSync('src/components/events/EventTableView.tsx', 'utf8'), /label="Priority"/);
});
