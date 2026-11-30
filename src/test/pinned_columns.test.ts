import assert from 'node:assert/strict';
import test from 'node:test';
import { pinInfo, pinOffsets, scrolledUnder } from '../lib/pinnedColumns.ts';

test('pinned columns: the separator column is the one next to the scrolling content', () => {
  const left = ['select', 'event'];
  const right = ['case', 'actions'];
  assert.deepEqual(pinInfo('select', left, right), { side: 'left', edge: false });
  assert.deepEqual(pinInfo('event', left, right), { side: 'left', edge: true });
  assert.deepEqual(pinInfo('case', left, right), { side: 'right', edge: true });
  assert.deepEqual(pinInfo('actions', left, right), { side: 'right', edge: false });
  assert.equal(pinInfo('type', left, right), undefined);
});

test('pinned columns: offsets add the measured widths from each side', () => {
  const widths: Record<string, number> = { select: 56, event: 280, case: 110, actions: 96 };
  const widthOf = (id: string) => widths[id] ?? 0;
  assert.deepEqual(pinOffsets(['select', 'event'], widthOf, 'left'), { offsets: { select: 0, event: 56 }, total: 336 });
  assert.deepEqual(pinOffsets(['case', 'actions'], widthOf, 'right'), { offsets: { actions: 0, case: 96 }, total: 206 });
  assert.deepEqual(pinOffsets(['hidden', 'event'], widthOf, 'left').offsets, { hidden: 0, event: 0 });
});

test('pinned columns: separators show only while content is under them', () => {
  assert.deepEqual(scrolledUnder(0, 800, 800), { left: false, right: false });
  assert.deepEqual(scrolledUnder(0, 800, 1040), { left: false, right: true });
  assert.deepEqual(scrolledUnder(120, 800, 1040), { left: true, right: true });
  assert.deepEqual(scrolledUnder(239.6, 800, 1040), { left: true, right: false });
});
