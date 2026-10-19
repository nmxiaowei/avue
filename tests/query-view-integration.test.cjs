const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader, uiComponentMock } = require('./helpers/source-loader.cjs');
const { renderer, node, flush, deferred, vue } = require('./helpers/vue-renderer.cjs');

async function mountQueryViews({ option = {}, search = {}, page = { currentPage: 5, pageSize: 20 }, window = {} } = {}) {
  const loader = createSourceLoader({ resolveMock: uiComponentMock, globals: { window } });
  const crud = loader.component('packages/element-plus/crud/index.vue');
  const mixin = loader.load('packages/element-plus/crud/query-view.ts').default;
  if (!crud.mixins.includes(mixin)) crud.mixins.push(mixin);
  const header = loader.component('packages/element-plus/crud/menu/header-search.vue');
  const form = loader.component('packages/element-plus/form/index.vue');
  const { cloneModel } = loader.load('src/core/model.ts');
  const query = vue.ref(search);
  const pagination = vue.ref(page);
  const config = vue.ref({ column: [
    { prop: 'name', label: 'Name', search: true, sortable: 'custom' },
    { prop: 'status', label: 'Status', search: true, searchValue: 'all', filters: [{ label: 'Open', value: 'open' }] },
  ], ...option });
  const reference = vue.ref();
  const events = [];
  const tableCalls = [];
  const errors = [];
  form.render = function () {
    return vue.h({ methods: { clearValidate() {}, validate(callback) { callback(true, {}); } }, render: () => vue.h('form') }, { ref: 'form' });
  };
  header.render = function () {
    return vue.h(form, { ref: 'form', option: this.option, modelValue: this.searchForm,
      'onUpdate:modelValue': value => { this.searchForm = value; } });
  };
  const table = {
    emits: ['sort-change', 'filter-change'],
    methods: {
      clearSort() { tableCalls.push(['clearSort']); this.$emit('sort-change', { prop: '', order: null }); },
      sort(prop, order) { tableCalls.push(['sort', prop, order]); this.$emit('sort-change', { prop, order }); },
      clearFilter() { tableCalls.push(['clearFilter']); this.$emit('filter-change', {}); },
      doLayout() { tableCalls.push(['doLayout']); },
    },
    render: () => vue.h('table'),
  };
  crud.render = function () {
    return vue.h('div', [vue.h(header, { ref: 'headerSearch' }), vue.h(table, {
      ref: 'table', onSortChange: this.sortChange, onFilterChange: this.filterChange,
    })]);
  };
  const app = renderer.createApp({ render() { return vue.h(crud, {
    ref: reference, option: config.value, search: query.value, page: pagination.value, data: [],
    'onUpdate:search': value => { events.push(['update:search', cloneModel(value)]); query.value = cloneModel(value); },
    'onUpdate:page': value => { events.push(['update:page', cloneModel(value)]); pagination.value = cloneModel(value); },
    onSearchChange: value => events.push(['search-change', cloneModel(value)]),
    onQueryViewChange: value => events.push(['query-view-change', cloneModel(value)]),
    onSortChange: value => events.push(['sort-change', cloneModel(value)]),
    onFilterChange: value => events.push(['filter-change', cloneModel(value)]),
  }); } });
  Object.assign(app.config.globalProperties, loader.load('src/utils/util.ts'), loader.load('src/utils/validate.ts'), {
    $AVUE: { optionValidate: false, crudOption: {}, formOption: {} }, $axios: async () => ({ data: [] }), $uploadFun: () => ({}),
  });
  app.config.errorHandler = error => errors.push(error);
  app.mount(node('root'));
  await flush(16);
  return { vm: reference.value, search: query, page: pagination, config, events, tableCalls, errors, loader,
    async unmount() { app.unmount(); await flush(); } };
}

test('real CRUD views restore custom search, table state and paging with one search, and reset initial defaults', async t => {
  const input = { custom: 'initial' };
  const form = await mountQueryViews({ search: input, option: { defaultSort: { prop: 'name', order: 'ascending' } } });
  t.after(() => form.unmount());
  assert.equal(form.search.value.status, 'all', 'HeaderSearch defaults must settle before the reset snapshot');
  form.search.value = { name: 'Alice', status: 'open', custom: 'slot', range: [1, 2] };
  form.page.value.pageSize = 40;
  form.vm.sortChange({ prop: 'name', order: 'descending' });
  form.vm.filterChange({ status: ['open'] });
  form.vm.tableOption.column[0].width = 180;
  form.vm.tableOption.column[1].hide = true;
  await flush();
  const first = await form.vm.saveQueryView('  First  ');
  assert.ok(first && first.id);
  form.search.value = { name: 'Bob', status: 'closed', other: 'remove', ids: [9] };
  form.page.value.pageSize = 10;
  form.vm.sortChange({ prop: 'status', order: 'ascending' });
  form.vm.filterChange({ status: ['closed'] });
  form.vm.tableOption.column[0].width = 300;
  await flush();
  const second = await form.vm.saveQueryView('Second');
  assert.notEqual(first.id, second.id);
  form.events.length = 0;
  assert.equal(await form.vm.applyQueryView(first.id), true);
  await flush();
  assert.equal(form.search.value.name, 'Alice');
  assert.equal(form.search.value.custom, 'slot');
  assert.deepEqual(form.search.value.range, [1, 2]);
  assert.equal(form.search.value.other, '');
  assert.deepEqual(form.search.value.ids, []);
  assert.equal(form.vm.$refs.headerSearch.$refs.form.form.other, '');
  assert.equal(form.page.value.currentPage, 1);
  assert.equal(form.page.value.pageSize, 40);
  assert.equal(form.vm.columnOption[0].width, 180);
  assert.equal(form.vm.columnOption[1].hide, true);
  assert.deepEqual(form.vm.columnOption[1].filteredValue, ['open']);
  assert.deepEqual(form.tableCalls.filter(call => call[0] === 'sort').at(-1), ['sort', 'name', 'descending']);
  assert.equal(form.events.filter(event => event[0] === 'search-change').length, 1);
  assert.equal(form.events.filter(event => ['sort-change', 'filter-change'].includes(event[0])).length, 0);
  assert.equal(form.events.filter(event => event[0] === 'query-view-change').length, 1);
  form.events.length = 0;
  assert.equal(await form.vm.resetQueryView(), true);
  await flush();
  assert.equal(form.search.value.name, '');
  assert.equal(form.search.value.status, 'all');
  assert.equal(form.search.value.custom, 'initial');
  assert.equal(form.page.value.pageSize, 20);
  assert.equal(form.vm.columnOption[0].width, undefined);
  assert.equal(form.vm.columnOption[1].hide, undefined);
  assert.deepEqual(form.vm.queryViewSort, { prop: 'name', order: 'ascending' });
  assert.equal(form.vm.activeQueryViewId, '');
  assert.equal(form.events.filter(event => event[0] === 'search-change').length, 1);
  assert.deepEqual(input, { custom: 'initial' });
  assert.deepEqual(form.errors, []);
});

test('real CRUD save, rename and delete validate names and keep stable IDs without changing the parent option', async t => {
  const writes = [];
  const original = { queryViewKey: 'table', queryViewSave: async (views, key) => { writes.push([views, key]); }, column: [{ prop: 'name', search: true }] };
  const form = await mountQueryViews({ option: original });
  t.after(() => form.unmount());
  const first = await form.vm.saveQueryView('First');
  const second = await form.vm.saveQueryView('Second');
  assert.equal(await form.vm.saveQueryView('  '), null);
  assert.equal(form.vm.queryViewError, 'invalidName');
  assert.equal(await form.vm.renameQueryView(second.id, ' first '), null);
  assert.equal(form.vm.queryViewError, 'duplicateName');
  assert.equal((await form.vm.renameQueryView(first.id, 'Renamed')).id, first.id);
  assert.equal(await form.vm.removeQueryView(second.id), true);
  assert.equal(form.vm.queryViews.length, 1);
  assert.equal(writes.at(-1)[1], 'table');
  writes.at(-1)[0][0].search.name = 'mutated adapter payload';
  assert.notEqual(form.vm.queryViews[0].search.name, 'mutated adapter payload');
  assert.equal(original.column[0].filteredValue, undefined);
  assert.deepEqual(form.errors, []);
});

test('memory-only views do not call adapters and persisted views load without automatic application', async t => {
  let reads = 0;
  let writes = 0;
  const memory = await mountQueryViews({ option: { queryViewLoad: () => { reads++; return []; }, queryViewSave: () => { writes++; } } });
  t.after(() => memory.unmount());
  await memory.vm.saveQueryView('Memory');
  await memory.vm.reloadQueryViews();
  assert.equal(memory.vm.queryViews.length, 1);
  assert.equal(reads, 0);
  assert.equal(writes, 0);
  const cache = new Map();
  const window = { sessionStorage: { getItem: key => cache.get(key), setItem: (key, value) => cache.set(key, value) } };
  const saved = await mountQueryViews({ window, option: { queryViewKey: 'table', queryViewStorage: 'session' } });
  saved.search.value.name = 'Saved';
  await flush();
  await saved.vm.saveQueryView('Persisted');
  await saved.unmount();
  const restored = await mountQueryViews({ window, option: { queryViewKey: 'table', queryViewStorage: 'session' } });
  t.after(() => restored.unmount());
  assert.equal(restored.vm.queryViews.length, 1);
  assert.equal(restored.vm.activeQueryViewId, '');
  assert.equal(restored.search.value.name, '');
  assert.equal(restored.events.filter(event => event[0] === 'search-change').length, 0);
});

test('async view loads ignore old table keys and adapter rejections remain recoverable', async t => {
  const old = deferred();
  const form = await mountQueryViews({ option: { queryViewKey: 'A', queryViewLoad: key => key === 'A' ? old.promise : [] } });
  t.after(() => form.unmount());
  form.config.value.queryViewKey = 'B';
  await flush(16);
  old.resolve([{ id: 'old', name: 'Old', search: {} }]);
  await flush();
  assert.deepEqual(form.vm.queryViews, []);
  form.config.value.queryViewLoad = async () => { throw new Error('offline'); };
  await flush(16);
  assert.equal(form.vm.queryViewError, 'loadFailed');
  assert.equal(form.vm.queryViewLoading, false);
  form.config.value.queryViewLoad = async () => [];
  await flush(16);
  assert.equal(form.vm.queryViewError, '');
});

test('failed and unmounted asynchronous saves cannot publish a view', async () => {
  const pending = deferred();
  const form = await mountQueryViews({ option: { queryViewKey: 'table', queryViewLoad: () => [], queryViewSave: () => pending.promise } });
  const saving = form.vm.saveQueryView('Pending');
  await flush();
  await form.unmount();
  pending.resolve();
  assert.equal(await saving, null);
  assert.deepEqual(form.vm.queryViews, []);
  const failed = await mountQueryViews({ option: { queryViewKey: 'table', queryViewLoad: () => [], queryViewSave: async () => { throw new Error('offline'); } } });
  assert.equal(await failed.vm.saveQueryView('Failed'), null);
  assert.equal(failed.vm.queryViewError, 'saveFailed');
  assert.deepEqual(failed.vm.queryViews, []);
  await failed.unmount();
});

test('successive apply calls publish a single search for the latest view', async t => {
  const form = await mountQueryViews();
  t.after(() => form.unmount());
  form.search.value.name = 'First';
  await flush();
  const first = await form.vm.saveQueryView('First');
  form.search.value.name = 'Second';
  await flush();
  const second = await form.vm.saveQueryView('Second');
  form.events.length = 0;
  const applyingFirst = form.vm.applyQueryView(first.id);
  const applyingSecond = form.vm.applyQueryView(second.id);
  assert.deepEqual(await Promise.all([applyingFirst, applyingSecond]), [false, true]);
  assert.equal(form.events.filter(event => event[0] === 'search-change').length, 1);
  assert.equal(form.search.value.name, 'Second', JSON.stringify(form.events));
  assert.deepEqual(form.errors, []);
});

test('new schema search defaults survive while removed column queries and table state are ignored', async t => {
  const form = await mountQueryViews();
  t.after(() => form.unmount());
  form.search.value = { name: 'Alice', status: 'open', custom: 'slot' };
  form.vm.sortChange({ prop: 'status', order: 'ascending' });
  form.vm.filterChange({ status: ['open'] });
  await flush();
  const saved = await form.vm.saveQueryView('Old schema');
  form.config.value.column = [
    { prop: 'name', search: true },
    { prop: 'added', search: true, searchValue: 'new default', width: 220 },
  ];
  await flush(16);
  assert.equal(await form.vm.applyQueryView(saved.id), true);
  await flush();
  assert.equal(form.search.value.added, 'new default');
  assert.equal(form.search.value.custom, 'slot');
  assert.equal(form.search.value.status, '');
  assert.equal(form.vm.queryViewSort, null);
  assert.deepEqual(form.vm.queryViewFilters, {});
  assert.equal(form.vm.columnOption.find(column => column.prop === 'added').width, 220);
  assert.deepEqual(form.errors, []);
});

test('grouped table leaf sorts and filters are restored using the real CRUD mixin', async t => {
  const form = await mountQueryViews({ search: { name: 'Alice' }, option: { column: [
    { prop: 'group', label: 'Group', children: [
      { prop: 'name', sortable: 'custom' }, { prop: 'status', filters: [{ label: 'Open', value: 'open' }] },
    ] },
  ] } });
  t.after(() => form.unmount());
  form.vm.sortChange({ prop: 'name', order: 'descending' });
  form.vm.filterChange({ status: ['open'] });
  const saved = await form.vm.saveQueryView('Grouped');
  form.search.value = { name: 'Bob' };
  await flush();
  assert.equal(await form.vm.applyQueryView(saved.id), true);
  await flush();
  assert.equal(form.search.value.name, 'Alice');
  assert.deepEqual(form.vm.queryViewSort, { prop: 'name', order: 'descending' });
  assert.deepEqual(form.vm.columnOption[0].children[1].filteredValue, ['open']);
  assert.deepEqual(form.errors, []);
});

test('disabled query views do not read or save persistence or emit query requests', async t => {
  let calls = 0;
  const form = await mountQueryViews({ option: { queryViewBtn: false, queryViewKey: 'table',
    queryViewLoad: () => { calls++; return []; }, queryViewSave: () => { calls++; } } });
  t.after(() => form.unmount());
  assert.equal(await form.vm.saveQueryView('Disabled'), null);
  assert.equal(await form.vm.resetQueryView(), false);
  assert.equal(calls, 0);
  assert.equal(form.events.filter(event => event[0] === 'search-change').length, 0);
});

test('data tools and query views are enabled by default through the real CRUD option defaults', async t => {
  const form = await mountQueryViews();
  t.after(() => form.unmount());
  assert.equal(Object.hasOwn(form.config.value, 'dataToolsBtn'), false);
  assert.equal(Object.hasOwn(form.config.value, 'queryViewBtn'), false);
  assert.equal(form.vm.dataToolsEnabled, true);
  assert.equal(form.vm.queryViewEnabled, true);
  assert.equal(form.vm.batchEditEnabled, true);
  const saved = await form.vm.saveQueryView('Default enabled');
  assert.ok(saved);
  assert.equal(await form.vm.applyQueryView(saved.id), true);
  assert.equal(form.events.filter(event => event[0] === 'search-change').length, 1);
});

test('the data tools master switch suppresses query views even when the individual switch is true', async t => {
  let reads = 0;
  let writes = 0;
  const form = await mountQueryViews({ option: { dataToolsBtn: false, queryViewBtn: true,
    batchEditBtn: true, queryViewKey: 'disabled',
    queryViewLoad: () => { reads++; return []; }, queryViewSave: () => { writes++; } } });
  t.after(() => form.unmount());
  assert.equal(form.vm.dataToolsEnabled, false);
  assert.equal(form.vm.queryViewEnabled, false);
  assert.equal(form.vm.batchEditEnabled, false);
  assert.equal(await form.vm.saveQueryView('Disabled'), null);
  assert.equal(await form.vm.reloadQueryViews(), null);
  assert.equal(await form.vm.resetQueryView(), false);
  assert.equal(await form.vm.applyQueryView('missing'), false);
  assert.equal(reads, 0);
  assert.equal(writes, 0);
  assert.equal(form.events.filter(event => event[0] === 'search-change').length, 0);
});

test('runtime master-switch changes discard old loads, allow re-enabling and retain individual false overrides', async t => {
  const old = deferred();
  let reads = 0;
  const form = await mountQueryViews({ option: { queryViewKey: 'runtime',
    queryViewLoad: () => ++reads === 1 ? old.promise : [] } });
  t.after(() => form.unmount());
  assert.equal(reads, 1);
  form.config.value.dataToolsBtn = false;
  await flush(16);
  old.resolve([{ id: 'old', name: 'Old pending view', search: {} }]);
  await flush();
  assert.deepEqual(form.vm.queryViews, []);
  assert.equal(form.vm.queryViewLoading, false);
  assert.equal(await form.vm.saveQueryView('Disabled'), null);
  form.config.value.dataToolsBtn = true;
  await flush(16);
  assert.equal(reads, 2);
  assert.equal(form.vm.queryViewEnabled, true);
  const saved = await form.vm.saveQueryView('Re-enabled');
  assert.ok(saved);
  assert.equal(await form.vm.applyQueryView(saved.id), true);
  form.config.value.queryViewBtn = false;
  form.config.value.batchEditBtn = false;
  await flush(16);
  assert.equal(form.vm.dataToolsEnabled, true);
  assert.equal(form.vm.queryViewEnabled, false);
  assert.equal(form.vm.batchEditEnabled, false);
  const queries = form.events.filter(event => event[0] === 'search-change').length;
  assert.equal(await form.vm.applyQueryView(saved.id), false);
  assert.equal(form.events.filter(event => event[0] === 'search-change').length, queries);
  assert.equal(reads, 2);
});

test('disabling data tools while saving or applying discards pending client updates and query events', async t => {
  const pending = deferred();
  const savingForm = await mountQueryViews({ option: { queryViewKey: 'saving', queryViewLoad: () => [],
    queryViewSave: () => pending.promise } });
  t.after(() => savingForm.unmount());
  const saving = savingForm.vm.saveQueryView('Pending');
  await flush();
  savingForm.config.value.dataToolsBtn = false;
  await flush(16);
  pending.resolve();
  assert.equal(await saving, null);
  assert.deepEqual(savingForm.vm.queryViews, []);
  assert.equal(savingForm.vm.queryViewLoading, false);
  const applyingForm = await mountQueryViews();
  t.after(() => applyingForm.unmount());
  const saved = await applyingForm.vm.saveQueryView('Saved');
  applyingForm.events.length = 0;
  const applying = applyingForm.vm.applyQueryView(saved.id);
  applyingForm.config.value.dataToolsBtn = false;
  assert.equal(await applying, false);
  await flush();
  assert.equal(applyingForm.events.filter(event => ['search-change', 'query-view-change'].includes(event[0])).length, 0);
  assert.equal(applyingForm.vm.queryViewApplying, false);
});

test('superseded async saves are serialized and cannot replace the latest view list', async t => {
  const first = deferred();
  const second = deferred();
  const writes = [];
  const form = await mountQueryViews({ option: { queryViewKey: 'table', queryViewLoad: () => [],
    queryViewSave: views => {
      writes.push(views);
      return writes.length === 1 ? first.promise : second.promise;
    } } });
  t.after(() => form.unmount());
  const older = form.vm.saveQueryView('Older');
  await flush();
  const newer = form.vm.saveQueryView('Newer');
  await flush();
  assert.equal(writes.length, 1, 'The newer adapter write must wait for the older write');
  first.reject(new Error('obsolete failure'));
  await flush();
  assert.equal(writes.length, 2);
  second.resolve();
  assert.equal(await older, null);
  assert.equal((await newer).name, 'Newer');
  assert.deepEqual(form.vm.queryViews.map(view => view.name), ['Newer']);
  assert.equal(form.vm.queryViewError, '');
});

test('reload after a pending save waits for persistence and ignores its older client completion', async t => {
  const pending = deferred();
  let stored = [];
  const form = await mountQueryViews({ option: { queryViewKey: 'table', queryViewLoad: () => stored,
    queryViewSave: async views => { await pending.promise; stored = views; } } });
  t.after(() => form.unmount());
  const saving = form.vm.saveQueryView('Saved');
  await flush();
  const loading = form.vm.reloadQueryViews();
  await flush();
  pending.resolve();
  assert.equal(await saving, null, 'The later reload owns the final client state');
  assert.equal((await loading)[0].name, 'Saved');
  assert.equal(form.vm.queryViews[0].name, 'Saved');
  assert.equal(form.vm.queryViewLoading, false);
});

test('an unmounted apply does not emit a search or query-view change', async () => {
  const form = await mountQueryViews();
  const saved = await form.vm.saveQueryView('Saved');
  form.events.length = 0;
  const applying = form.vm.applyQueryView(saved.id);
  await form.unmount();
  assert.equal(await applying, false);
  assert.equal(form.events.filter(event => ['search-change', 'query-view-change'].includes(event[0])).length, 0);
});

test('each query-view key retains its own reset defaults for search, sort, columns and paging', async t => {
  const form = await mountQueryViews({ search: { tenantHint: 'Tenant A' }, page: { currentPage: 3, pageSize: 20 },
    option: { queryViewKey: 'A', queryViewLoad: () => [], defaultSort: { prop: 'name', order: 'ascending' },
      column: [{ prop: 'name', search: true, searchValue: 'A default', width: 111 }] } });
  t.after(() => form.unmount());
  form.config.value.queryViewKey = 'B';
  form.config.value.defaultSort = { prop: 'name', order: 'descending' };
  form.config.value.column = [{ prop: 'name', search: true, searchValue: 'B default', width: 222 }];
  form.search.value = { tenantHint: 'Tenant B', name: 'B default' };
  form.page.value = { currentPage: 4, pageSize: 50 };
  await flush(16);
  form.search.value.name = 'Edited B';
  form.vm.columnOption[0].width = 333;
  form.page.value.pageSize = 10;
  await flush();
  assert.equal(await form.vm.resetQueryView(), true);
  assert.equal(form.search.value.tenantHint, 'Tenant B');
  assert.equal(form.search.value.name, 'B default');
  assert.deepEqual(form.vm.queryViewSort, { prop: 'name', order: 'descending' });
  assert.equal(form.vm.columnOption[0].width, 222);
  assert.equal(form.page.value.pageSize, 50);
  form.config.value.queryViewKey = 'A';
  form.config.value.defaultSort = { prop: 'name', order: 'ascending' };
  form.config.value.column = [{ prop: 'name', search: true, searchValue: 'A default', width: 999 }];
  form.search.value = { tenantHint: 'Current A edit', name: 'Edited A' };
  await flush(16);
  assert.equal(await form.vm.resetQueryView(), true);
  assert.equal(form.search.value.tenantHint, 'Tenant A');
  assert.equal(form.search.value.name, 'A default');
  assert.equal(form.vm.columnOption[0].width, 111);
  assert.equal(form.page.value.pageSize, 20);
});

test('an old key save does not block loading or saving another key while same-key writes stay serialized', async t => {
  const old = deferred();
  const loads = [];
  const saves = [];
  const form = await mountQueryViews({ option: { queryViewKey: 'A',
    queryViewLoad: key => { loads.push(key); return []; },
    queryViewSave: (_views, key) => { saves.push(key); return key === 'A' ? old.promise : undefined; } } });
  t.after(() => form.unmount());
  const savingA = form.vm.saveQueryView('A pending');
  await flush();
  form.config.value.queryViewKey = 'B';
  await flush(16);
  assert.deepEqual(loads, ['A', 'B']);
  assert.equal(form.vm.queryViewLoading, false);
  const savedB = await form.vm.saveQueryView('B available');
  assert.ok(savedB);
  assert.deepEqual(saves, ['A', 'B']);
  old.resolve();
  assert.equal(await savingA, null);
  assert.deepEqual(form.vm.queryViews.map(view => view.name), ['B available']);
});

test('grouped leaf layout restores widths, visibility, fixed position and sibling order', async t => {
  const form = await mountQueryViews({ option: { column: [{ label: 'Group', children: [
    { prop: 'name', label: 'Name', width: 100 },
    { prop: 'status', label: 'Status' },
  ] }] } });
  t.after(() => form.unmount());
  const leaves = form.vm.columnOption[0].children;
  leaves[0].width = 250;
  leaves[0].fixed = 'left';
  leaves[1].hide = true;
  leaves.reverse();
  const saved = await form.vm.saveQueryView('Grouped layout');
  assert.equal(await form.vm.applyQueryView(saved.id), true);
  const restored = form.vm.columnOption[0].children;
  assert.deepEqual(restored.map(column => column.prop), ['status', 'name']);
  assert.equal(restored[0].hide, true);
  assert.equal(restored[1].width, 250);
  assert.equal(restored[1].fixed, 'left');
  assert.equal(await form.vm.resetQueryView(), true);
  assert.deepEqual(form.vm.columnOption[0].children.map(column => column.prop), ['name', 'status']);
  assert.equal(form.vm.columnOption[0].children[0].width, 100);
  assert.equal(form.vm.columnOption[0].children[0].fixed, undefined);
  assert.equal(form.vm.columnOption[0].children[1].hide, undefined);
});

test('legacy query-view layout does not restore obsolete sorting or filter-option definitions', async t => {
  const legacy = { id: 'legacy', name: 'Legacy', search: {}, fields: ['name', 'status'], sort: null, filters: {},
    columns: { version: 1, columns: [
      { prop: 'name', order: 0, width: 180, sortable: 'custom' },
      { prop: 'status', order: 1, filters: [{ label: 'Old', value: 'old' }] },
    ] } };
  const form = await mountQueryViews({ option: { queryViewKey: 'legacy', queryViewLoad: () => [legacy], column: [
    { prop: 'name', sortable: 'custom' }, { prop: 'status', filters: [{ label: 'Old', value: 'old' }] },
  ] } });
  t.after(() => form.unmount());
  form.config.value.column[0].sortable = false;
  form.config.value.column[1].filters = [{ label: 'New', value: 'new' }];
  await flush(16);
  assert.equal(await form.vm.applyQueryView('legacy'), true);
  assert.equal(form.vm.columnOption[0].width, 180);
  assert.equal(form.vm.columnOption[0].sortable, false);
  assert.deepEqual(form.vm.columnOption[1].filters, [{ label: 'New', value: 'new' }]);
  const saved = await form.vm.saveQueryView('New safe layout');
  assert.equal(saved.columns.columns.some(column => Object.hasOwn(column, 'filters') || Object.hasOwn(column, 'sortable')), false);
});

test('restored query state drops disabled sorting and obsolete explicit filter choices', async t => {
  const form = await mountQueryViews({ option: { column: [
    { prop: 'name', sortable: 'custom' },
    { prop: 'status', filters: [{ label: 'Old', value: 'old' }, { label: 'New', value: 'new' },
      { label: 'Zero', value: 0 }, { label: 'False', value: false }] },
  ] } });
  t.after(() => form.unmount());
  form.vm.sortChange({ prop: 'name', order: 'descending' });
  form.vm.filterChange({ status: ['old', 'new', 0, false] });
  const saved = await form.vm.saveQueryView('Saved conditions');
  form.config.value.column[0].sortable = false;
  form.config.value.column[1].filters = [{ label: 'New', value: 'new' }, { label: 'Zero', value: 0 }, { label: 'False', value: false }];
  await flush(16);
  form.tableCalls.length = 0;
  form.events.length = 0;
  assert.equal(await form.vm.applyQueryView(saved.id), true);
  assert.equal(form.vm.queryViewSort, null);
  assert.deepEqual(form.vm.queryViewFilters, { status: ['new', 0, false] });
  assert.deepEqual(form.vm.columnOption[1].filteredValue, ['new', 0, false]);
  assert.equal(form.tableCalls.some(call => call[0] === 'sort'), false);
  assert.equal(form.events.filter(event => event[0] === 'search-change').length, 1);
  assert.equal(form.events.filter(event => ['sort-change', 'filter-change'].includes(event[0])).length, 0);
  form.config.value.column[1].filters = false;
  await flush(16);
  assert.equal(await form.vm.applyQueryView(saved.id), true);
  assert.deepEqual(form.vm.queryViewFilters, {});
  assert.deepEqual(form.vm.columnOption[1].filteredValue, []);
});

test('storage aliases keep the same defaults and pending write namespace', async t => {
  const pending = deferred();
  let reads = 0;
  const form = await mountQueryViews({ option: { queryViewKey: 'aliases', queryViewStorage: 'local',
    queryViewLoad: () => { reads++; return []; }, queryViewSave: () => pending.promise } });
  t.after(() => form.unmount());
  const saving = form.vm.saveQueryView('Pending');
  await flush();
  form.config.value.queryViewStorage = 'localStorage';
  await flush(16);
  pending.resolve();
  assert.ok(await saving, 'Equivalent storage names must not invalidate an in-flight operation');
  assert.equal(reads, 1);
  assert.deepEqual(form.vm.queryViews.map(view => view.name), ['Pending']);
});
