import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTagName, validateTagName, tagPermissions, type Tag } from '../features/tags/model.ts';

const tags: Tag[] = [{ id: '1', name: 'Monkey risk', source: 'Starting list', status: 'Active', createdBy: 'System', createdAt: '2026-01-01' }];
test('tag names collapse whitespace and reject case insensitive duplicates', () => {
  assert.equal(normalizeTagName('  Monkey   risk  '), 'Monkey risk');
  assert.match(validateTagName(tags, ' monkey  RISK ') || '', /already exists/);
  assert.equal(validateTagName(tags, 'monkey risk', '1'), undefined);
  assert.ok(validateTagName(tags, '  '));
});
test('tag permissions restrict management and asset edits by role', () => {
  assert.deepEqual(tagPermissions('Admin'), {canViewManagement:true, canManage:true, canEditAsset:true});
  assert.deepEqual(tagPermissions('Operator'), {canViewManagement:false, canManage:false, canEditAsset:true});
  assert.deepEqual(tagPermissions('Viewer'), {canViewManagement:false, canManage:false, canEditAsset:false});
  assert.deepEqual(tagPermissions('Field'), {canViewManagement:false, canManage:false, canEditAsset:false});
});

import { matchesTags, mergeImpact, type Assignment } from '../features/tags/model.ts';
const assignment = (tagId: string): Assignment => ({ tagId, source: 'Manual', addedBy: 'Operator', addedAt: '2026-01-01' });
test('tag filtering matches any or all and treats an empty filter as unrestricted', () => {
  const items = [assignment('one'), assignment('two')];
  assert.equal(matchesTags(items, ['one', 'three'], 'any'), true);
  assert.equal(matchesTags(items, ['one', 'three'], 'all'), false);
  assert.equal(matchesTags(items, ['one', 'two'], 'all'), true);
  assert.equal(matchesTags([], [], 'all'), true);
});
test('merge impact counts assets with either selected tag only once', () => {
  assert.deepEqual(mergeImpact({a:[assignment('one'),assignment('two')],b:[assignment('one')],c:[assignment('other')]},['one','two']), {affected:2,duplicates:1,resultingCount:2});
});
