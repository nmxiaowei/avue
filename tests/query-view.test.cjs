const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');

function core(window = {}) {
  return createSourceLoader({ globals: { window } }).load('src/core/query-view.ts');
}
function snapshot(extra = {}) {
  return { search: { name: 'Alice', custom: ['active'] }, fields: ['name'], sort: { prop: 'name', order: 'ascending' },
    filters: { name: ['Alice'] }, columns: { version: 1, columns: [{ prop: 'name', order: 0, width: 180 }] }, pageSize: 20, ...extra };
}

test('query views validate names, preserve IDs on explicit updates and clone all stored values', () => {
  const query = core();
  const source = snapshot();
  const first = query.upsertQueryView([], source, '  My view  ');
  assert.equal(first.view.name, 'My view');
  source.search.custom.push('later');
  assert.deepEqual(first.view.search.custom, ['active']);
  assert.throws(() => query.upsertQueryView(first.views, snapshot(), 'my VIEW'), { code: 'duplicateName' });
  assert.throws(() => query.upsertQueryView(first.views, snapshot(), '   '), { code: 'invalidName' });
  assert.throws(() => query.upsertQueryView(first.views, snapshot(), 'Missing', 'unknown'), { code: 'notFound' });
  const renamed = query.upsertQueryView(first.views, first.view, 'Renamed', first.view.id);
  assert.equal(renamed.view.id, first.view.id);
  assert.equal(first.views[0].name, 'My view');
  assert.equal(renamed.views.length, 1);
});

for (const [type, storageName] of [['local', 'localStorage'], ['session', 'sessionStorage']]) {
  test(`${type} query persistence isolates table keys and does not restore active state`, () => {
    const values = new Map();
    const query = core({ [storageName]: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) } });
    const saved = query.upsertQueryView([], snapshot(), 'Saved').views;
    assert.deepEqual(query.saveQueryViews('table-A', saved, type), {});
    assert.equal(values.has('AVUE_QUERY_VIEWS:table-A'), true);
    assert.deepEqual(query.loadQueryViews('table-A', type).views, saved);
    assert.deepEqual(query.loadQueryViews('table-B', type).views, []);
    assert.equal(Object.hasOwn(JSON.parse(values.get('AVUE_QUERY_VIEWS:table-A')), 'activeQueryViewId'), false);
  });
}

test('blocked or corrupt persistence reports a recoverable status and missing keys use memory only', () => {
  const denied = {};
  Object.defineProperty(denied, 'localStorage', { get() { throw new Error('denied'); } });
  const query = core(denied);
  assert.equal(query.loadQueryViews('table').error, 'storageUnavailable');
  assert.equal(query.saveQueryViews('table', []).error, 'storageUnavailable');
  assert.deepEqual(query.loadQueryViews(''), { views: [] });
  assert.deepEqual(query.saveQueryViews('', []), {});
  assert.equal(core({ localStorage: { getItem: () => '{bad' } }).loadQueryViews('table').error, 'invalidCache');
  assert.throws(() => query.normalizeQueryViews({ version: 9, views: [] }), { code: 'invalidCache' });
  assert.throws(() => query.normalizeQueryViews([{ id: 'bad', name: 'Bad' }]), { code: 'invalidCache' });
});

test('persistence keeps explicit undefined query clears distinct from missing schema fields', () => {
  const values = new Map();
  const query = core({ localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) } });
  const saved = query.upsertQueryView([], snapshot({ search: { amount: undefined, enabled: false }, fields: ['amount', 'enabled'] }), 'Cleared').views;
  query.saveQueryViews('table', saved);
  const loaded = query.loadQueryViews('table').views[0];
  assert.equal(Object.hasOwn(loaded.search, 'amount'), true);
  assert.equal(loaded.search.amount, undefined);
  const resolved = query.resolveQueryView(loaded, { ...snapshot(), fields: ['amount', 'enabled'], search: { amount: 5, enabled: true } },
    [{ prop: 'amount' }, { prop: 'enabled' }]);
  assert.equal(resolved.search.amount, undefined);
  assert.equal(resolved.search.enabled, false);
});

test('local persistence restores Date, Date arrays and nested search dates without converting ordinary ISO strings', () => {
  const values = new Map();
  const query = core({ localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) } });
  const first = new Date('2026-10-01T08:30:00.000Z');
  const second = new Date('2026-10-19T15:45:00.000Z');
  const source = snapshot({ search: {
    at: first, range: [first, second], nested: { rows: [{ at: second }], empty: undefined },
    plain: first.toISOString(), absent: undefined,
  } });
  const saved = query.upsertQueryView([], source, 'Dates').views;
  query.saveQueryViews('table', saved);
  const loaded = query.loadQueryViews('table').views[0];
  assert.ok(loaded.search.at instanceof Date);
  assert.equal(loaded.search.at.getTime(), first.getTime());
  assert.ok(loaded.search.range.every(value => value instanceof Date));
  assert.deepEqual(loaded.search.range.map(value => value.getTime()), [first.getTime(), second.getTime()]);
  assert.ok(loaded.search.nested.rows[0].at instanceof Date);
  assert.equal(loaded.search.nested.rows[0].at.getTime(), second.getTime());
  assert.equal(loaded.search.plain, first.toISOString());
  assert.equal(typeof loaded.search.plain, 'string');
  assert.equal(Object.hasOwn(loaded.search, 'absent'), true);
  assert.equal(loaded.search.absent, undefined);
  assert.equal(source.search.at, first);
  assert.equal(typeof JSON.parse(values.get('AVUE_QUERY_VIEWS:table')).views[0].search.at, 'string');
});

test('schema reconciliation retains new defaults and custom slot queries while dropping removed schema fields', () => {
  const query = core();
  const defaults = { ...snapshot({ search: { added: 'default', old: 'old default', customDefault: 'keep' }, fields: ['old', 'added'] }), id: '', name: '' };
  const saved = query.upsertQueryView([], snapshot({ search: { old: 'obsolete', name: 'Alice', custom: 'slot' }, fields: ['old', 'name'],
    sort: { prop: 'old', order: 'descending' }, filters: { old: ['bad'], name: ['Alice'] },
    columns: { version: 1, columns: [{ prop: 'old', order: 0 }, { prop: 'name', order: 1, width: 150 }] } }), 'Saved').view;
  const resolved = query.resolveQueryView(saved, defaults, [{ prop: 'name' }, { prop: 'added' }]);
  assert.deepEqual(resolved.search, { added: 'default', customDefault: 'keep', name: 'Alice', custom: 'slot' });
  assert.equal(resolved.sort, null);
  assert.deepEqual(resolved.filters, { name: ['Alice'] });
  assert.deepEqual(resolved.columns.columns, [{ prop: 'name', order: 1, width: 150 }]);
  assert.equal(saved.search.old, 'obsolete');
});

test('switching views explicitly clears previous scalar, array and object query fields for Form merge', () => {
  const query = core();
  const current = { text: 'old', ids: [1], nested: { id: 1 }, count: 3, enabled: true, keep: 'old' };
  const next = { keep: 'new' };
  assert.deepEqual(query.clearPreviousQuery(current, next), { keep: 'new', text: '', ids: [], nested: {}, count: undefined, enabled: undefined });
  assert.deepEqual(current.ids, [1]);
  assert.deepEqual(next, { keep: 'new' });
});

test('grouped headers retain searchable leaf fields, sorts and filters without flattening the column layout', () => {
  const query = core();
  const grouped = [{ prop: 'group', label: 'Group', children: [{ prop: 'name', searchProp: 'keyword' },
    { label: 'Nested group', children: [{ prop: 'status' }] }] }, { prop: 'new' }];
  const saved = query.upsertQueryView([], snapshot({ fields: ['name', 'keyword', 'status'],
    search: { name: 'Alice', keyword: 'custom mapping' }, filters: { status: ['open'] },
    columns: { version: 1, columns: [{ prop: 'group', order: 0, width: 300 }] } }), 'Grouped').view;
  const resolved = query.resolveQueryView(saved, { ...snapshot(), fields: [], search: {} }, grouped);
  assert.deepEqual(query.queryViewFields(grouped), ['name', 'keyword', 'status', 'new']);
  assert.deepEqual(resolved.sort, { prop: 'name', order: 'ascending' });
  assert.deepEqual(resolved.filters, { status: ['open'] });
  assert.deepEqual(resolved.search, { name: 'Alice', keyword: 'custom mapping' });
  assert.deepEqual(resolved.columns.columns, [{ prop: 'group', order: 0, width: 300 }]);
  assert.equal(grouped[0].children.length, 2);
});

test('schema restrictions are explicit while automatic filter choices and unspecified sorting remain compatible', () => {
  const query = core();
  const saved = query.upsertQueryView([], snapshot({ filters: { name: ['Alice'], status: ['old'], automatic: ['unknown'], disabled: ['hidden'] } }), 'Schema').view;
  const resolved = query.resolveQueryView(saved, { ...snapshot(), fields: [], search: {} }, [
    { prop: 'name' }, { prop: 'status', filters: [] }, { prop: 'automatic', filters: true }, { prop: 'disabled', filters: false },
  ]);
  assert.deepEqual(resolved.sort, { prop: 'name', order: 'ascending' });
  assert.deepEqual(resolved.filters, { name: ['Alice'], automatic: ['unknown'] });
  assert.equal(query.normalizeQueryViewStorage('local'), query.normalizeQueryViewStorage('localStorage'));
  assert.equal(query.normalizeQueryViewStorage('session'), query.normalizeQueryViewStorage('sessionStorage'));
});

test('query-view locale messages cover the same UI and error keys in all three languages', () => {
  const messages = createSourceLoader().load('src/locale/messages/query-view.ts').default;
  const keys = Object.keys(messages['zh-cn']).sort();
  assert.deepEqual(Object.keys(messages.zh).sort(), keys);
  assert.deepEqual(Object.keys(messages.en).sort(), keys);
  for (const locale of Object.values(messages)) for (const value of Object.values(locale)) assert.ok(value.trim());
});
