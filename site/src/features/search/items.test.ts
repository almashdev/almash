import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkItems, rankItems } from '../../../../packages/kit/src/search/rank.ts';
import { GROUPS, searchItems } from './items.ts';

const src = {
  pages: [{ path: '/', title: 'Almash', group: 'main' as const }, { path: '/careers', title: 'Careers at Almash', group: 'main' as const },
    { path: '/careers/field-crew', title: 'Field Crew', group: 'careers' as const }, { path: '/brands/acme', title: 'Acme', group: 'brands' as const }],
  brands: [{ id: 'acme', name: 'Acme', summary: 'Makes things', what: ['things', 'tools'] }]
};

test('the list passes the kit check', () => assert.deepEqual(checkItems(searchItems(src), GROUPS), []));
test('login finds the staff door first', () => assert.equal(rankItems(searchItems(src), 'login')[0]!.h, '/staff'));
test('a company is found by what it does', () => assert.equal(rankItems(searchItems(src), 'tools')[0]!.h, '/brands/acme'));
test('a role is found as a job', () => assert.equal(rankItems(searchItems(src), 'field')[0]!.g, 'careers'));
test('a company is listed once, as a company', () => assert.equal(searchItems(src).filter((i) => i.h === '/brands/acme').length, 1));
test('jobs finds the careers page', () => assert.equal(rankItems(searchItems(src), 'jobs')[0]!.h, '/careers'));
