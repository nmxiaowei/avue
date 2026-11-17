const assert = require('node:assert/strict');
const test = require('node:test');
const { fixture, deferred, flush } = require('./helpers/dictionary-source.cjs');
const { mountForm } = require('./helpers/form-source.cjs');

test('a failed remote column reports its prop while the other batch result is applied', async () => {
  const error = new Error('kind unavailable');
  const safe = fixture({ column: [
    { prop: 'kind', dicUrl: '/kind' }, { prop: 'other', dicUrl: '/other' },
  ] }, 'form', async request => {
    if (request.url === '/kind') throw error;
    return { data: [{ value: 'ok', label: 'Available' }] };
  });
  safe.DIC.kind = [{ value: 'previous' }];
  const result = await safe.handleLoadDic();
  assert.deepEqual(safe.DIC.other, [{ value: 'ok', label: 'Available' }]);
  assert.deepEqual(safe.DIC.kind, [{ value: 'previous' }]);
  assert.deepEqual(result.other, safe.DIC.other);
  assert.equal(safe.events.length, 1);
  assert.deepEqual(safe.events[0], ['dic-error', { type: 'dic', prop: 'kind', error }]);
  assert.equal(safe.dicLoading, false);
});

test('a rejected asynchronous local dictionary does not discard another local result', async () => {
  const error = new Error('local unavailable');
  const safe = fixture({ column: [
    { prop: 'kind', dicData: async () => { throw error; } },
    { prop: 'other', dicData: async () => [{ value: 'ok' }] },
  ] });
  await safe.handleLocalDic();
  assert.deepEqual(safe.DIC.other, [{ value: 'ok' }]);
  assert.deepEqual(safe.events[0], ['dic-error', { type: 'local-dic', prop: 'kind', error }]);
});

test('a failed row dictionary preserves successful rows and reports the failed column', async () => {
  const error = new Error('first row unavailable');
  const column = { prop: 'kind', dicUrl: '/kind/{{category}}' };
  const rows = [{ category: 'A' }, { category: 'B' }];
  const safe = fixture({ column: [column] }, 'crud', async request => {
    if (request.url === '/kind/A') throw error;
    return { data: [{ value: 'ok' }] };
  });
  safe.data = rows;
  await safe.handleLoadRowDic();
  assert.deepEqual(safe.getRowDic(rows[1], column), [{ value: 'ok' }]);
  assert.deepEqual(safe.events[0], ['dic-error', { type: 'row-dic', prop: 'kind', error }]);
});

test('a failed cascader batch entry preserves successful columns', async () => {
  const error = new Error('city unavailable');
  const safe = fixture({ column: [
    { prop: 'city', parentProp: 'province', dicUrl: '/city/{{key}}' },
    { prop: 'county', parentProp: 'province', dicUrl: '/county/{{key}}' },
  ] }, 'crud', async request => {
    if (request.url === '/city/A') throw error;
    return { data: [{ value: 'ok' }] };
  });
  safe.data = [{ province: 'A' }];
  await safe.handleLoadCascaderDic();
  assert.deepEqual(safe.cascaderDIC[0].county, [{ value: 'ok' }]);
  assert.deepEqual(safe.events[0], ['dic-error', { type: 'cascader', prop: 'city', error }]);
});

test('an explicitly replaced column suppresses its old batch failure without hiding another success', async () => {
  const pending = deferred();
  const safe = fixture({ column: [
    { prop: 'kind', dicUrl: '/kind' }, { prop: 'other', dicUrl: '/other' },
  ] }, 'form', request => request.url === '/kind' ? pending.promise : Promise.resolve({ data: [{ value: 'ok' }] }));
  const batch = safe.handleLoadDic();
  await flush();
  await safe.updateDic('kind', [{ value: 'manual' }]);
  pending.reject(new Error('obsolete'));
  await batch;
  assert.deepEqual(safe.DIC.kind, [{ value: 'manual' }]);
  assert.deepEqual(safe.DIC.other, [{ value: 'ok' }]);
  assert.deepEqual(safe.events, []);
});

test('a single dictionary failure keeps the existing event contract and adds the prop', async () => {
  const error = new Error('unavailable');
  const column = { prop: 'kind', dicUrl: '/kind' };
  const safe = fixture({ column: [column] }, 'form', async () => { throw error; });
  assert.equal(await safe.requestDic({ column }, 'reload:kind'), null);
  assert.deepEqual(safe.events[0], ['dic-error', { type: 'reload:kind', error, prop: 'kind' }]);
});

test('Form refreshes only the dictionary whose remote request configuration changed', async t => {
  const calls = [];
  const form = await mountForm({ option: { column: [
    { prop: 'kind', type: 'select', dicUrl: '/kind/A', dicQuery: { category: 'A' } },
    { prop: 'other', type: 'select', dicUrl: '/other' },
  ] }, axios: async request => {
    calls.push(request);
    return { data: [{ value: '7', label: request.url }] };
  } });
  t.after(() => form.unmount());
  assert.equal(calls.length, 2);
  form.config.value.column[0].dicUrl = '/kind/B';
  await flush();
  assert.equal(calls.length, 3);
  assert.equal(form.vm.DIC.kind[0].label, '/kind/B');
  form.config.value.column[0].dicQuery.category = 'B';
  await flush();
  assert.equal(calls.length, 4);
  assert.equal(calls[3].params.category, 'B');
  form.config.value.column[0].dataType = 'number';
  await flush();
  assert.equal(calls.length, 5);
  assert.equal(form.vm.DIC.kind[0].value, 7);
  form.config.value.column[0].label = 'New label';
  form.config.value.column[0].display = false;
  await flush();
  assert.equal(calls.length, 5, 'Presentation changes must not issue dictionary requests');
  assert.equal(calls.filter(request => request.url === '/other').length, 1);
  assert.deepEqual(form.dictionaryErrors, []);
});

test('a remote configuration replacement invalidates the pending initial response', async t => {
  const first = deferred();
  const second = deferred();
  const calls = [];
  const form = await mountForm({ option: { column: [
    { prop: 'kind', type: 'select', dicUrl: '/kind/A' },
  ] }, axios: request => {
    calls.push(request.url);
    return request.url === '/kind/A' ? first.promise : second.promise;
  } });
  t.after(() => form.unmount());
  form.config.value.column[0].dicUrl = '/kind/B';
  await flush();
  assert.deepEqual(calls, ['/kind/A', '/kind/B']);
  second.resolve({ data: [{ value: 'B' }] });
  await flush();
  first.resolve({ data: [{ value: 'A' }] });
  await flush();
  assert.deepEqual(form.vm.DIC.kind, [{ value: 'B' }]);
  assert.equal(form.vm.dicLoading, false);
});

test('presentation-only option changes preserve explicit manual dictionaries', async t => {
  const form = await mountForm({ option: { column: [
    { prop: 'kind', type: 'select', dicData: [{ value: 'original' }] },
  ] } });
  t.after(() => form.unmount());
  await form.vm.updateDic('kind', [{ value: 'manual' }]);
  form.config.value.column[0].label = 'New label';
  await flush();
  assert.deepEqual(form.vm.DIC.kind, [{ value: 'manual' }]);
});

test('a selective local configuration reload does not discard an unrelated pending local dictionary', async t => {
  const first = deferred();
  const oldOther = deferred();
  const newOther = deferred();
  const form = await mountForm({ option: { column: [
    { prop: 'kind', type: 'select', dicData: () => first.promise },
    { prop: 'other', type: 'select', dicData: () => oldOther.promise },
  ] } });
  t.after(() => form.unmount());
  form.config.value.column[1].dicData = () => newOther.promise;
  await flush();
  newOther.resolve([{ value: 'new other' }]);
  first.resolve([{ value: 'kind' }]);
  oldOther.resolve([{ value: 'old other' }]);
  await flush();
  assert.deepEqual(form.vm.DIC.kind, [{ value: 'kind' }]);
  assert.deepEqual(form.vm.DIC.other, [{ value: 'new other' }]);
  assert.deepEqual(form.dictionaryErrors, []);
});

test('a manual dictionary supersedes an in-flight configuration refresh and a later refresh can replace it', async t => {
  const configured = deferred();
  const form = await mountForm({ option: { column: [
    { prop: 'kind', type: 'select', dicUrl: '/kind/A' },
  ] }, axios: request => request.url === '/kind/B' ? configured.promise : Promise.resolve({ data: [{ value: request.url }] }) });
  t.after(() => form.unmount());
  form.config.value.column[0].dicUrl = '/kind/B';
  await flush();
  await form.vm.updateDic('kind', [{ value: 'manual' }]);
  configured.resolve({ data: [{ value: 'stale B' }] });
  await flush();
  assert.deepEqual(form.vm.DIC.kind, [{ value: 'manual' }]);
  form.config.value.column[0].dicUrl = '/kind/C';
  await flush();
  assert.deepEqual(form.vm.DIC.kind, [{ value: '/kind/C' }]);
});
