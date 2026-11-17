const test = require('node:test');
const assert = require('node:assert/strict');
const { dic, fixture, deferred, flush } = require('./helpers/dictionary-source.cjs');

test('local normalization preserves frozen source nodes and custom children', async () => {
  const original = Object.freeze([Object.freeze({ id: '2', nodes: Object.freeze([Object.freeze({ id: '3' })]) })]);
  const loaded = dic.loadLocalDic({ column: [{ prop: 'kind', props: { value: 'id', children: 'nodes' }, dataType: 'number', dicData: original }] });
  assert.equal(loaded.data.kind[0].id, 2);
  assert.equal(loaded.data.kind[0].nodes[0].id, 3);
  assert.equal(original[0].id, '2');
  assert.notEqual(loaded.data.kind[0], original[0]);
  await loaded.pending;
});
test('option-level dicData uses column dataType without mutating the source', async () => {
  const original = [{ value: '4' }];
  const loaded = dic.loadLocalDic({ dicData: { kind: original }, column: [{ prop: 'kind', dataType: 'number' }] });
  assert.equal(loaded.data.kind[0].value, 4);
  assert.equal(original[0].value, '4');
  await loaded.pending;
});
test('sendDic snapshots form templates and normalizes formatter output once', async () => {
  const original = [{ value: '5' }];
  const form = { category: 7 };
  let config, formatterCalls = 0, formatterCategory;
  const pending = dic.sendDic({
    column: { dicUrl: '/dict/{{category}}', dicQuery: { category: '{{category}}' }, dicHeaders: { category: '{{category}}' }, dataType: 'number',
      dicFormatter: (response, context) => { formatterCalls++; formatterCategory = context.category; return response; } },
    form,
  }, { $axios: request => { config = request; return Promise.resolve({ data: original }); } });
  form.category = 99;
  const loaded = await pending;
  assert.equal(config.url, '/dict/7');
  assert.equal(config.params.category, 7);
  assert.equal(config.headers.category, 7);
  assert.equal(formatterCategory, 7);
  assert.equal(formatterCalls, 1);
  assert.equal(loaded[0].value, 5);
  assert.equal(original[0].value, '5');
});
test('requestDic supplies current form, parent value and column dataType', async () => {
  let config;
  const column = { prop: 'child', parentProp: 'parent', dicUrl: '/dict/{{parent}}', dicQuery: { key: '{{key}}' }, dataType: 'number' };
  const safe = fixture({ column: [column] }, 'form', request => { config = request; return Promise.resolve({ data: [{ value: '8' }] }); });
  safe.form = { parent: 6 };
  const request = safe.requestDic({ column }, 'manual:child');
  safe.form.parent = 100;
  const list = await request;
  assert.equal(config.url, '/dict/6');
  assert.equal(config.params.key, 6);
  assert.equal(list[0].value, 8);
  assert.equal(safe.dicLoading, false);
});

test('async formatter output is normalized after resolution', async () => {
  const source = [{ value: '12' }];
  const list = await dic.sendDic({
    column: { dicUrl: '/kind', dataType: 'number', dicFormatter: async () => source },
  }, { $axios: async () => ({ data: {} }) });
  assert.equal(list[0].value, 12);
  assert.equal(source[0].value, '12');
});
test('explicit empty updateDic clears without requesting or invoking formatter', async () => {
  let requests = 0, formats = 0;
  const safe = fixture({ column: [{ prop: 'kind', dicUrl: '/kind', dicFormatter: () => { formats++; return [{ value: 1 }]; } }] }, 'form', () => { requests++; return Promise.resolve({ data: [] }); });
  safe.DIC.kind = [{ value: 10 }];
  await safe.updateDic('kind', []);
  assert.deepEqual(safe.DIC.kind, []);
  assert.equal(requests, 0);
  assert.equal(formats, 0);
});
test('manual dictionary is normalized without changing caller input', async () => {
  const safe = fixture({ column: [{ prop: 'kind', dataType: 'number' }] });
  const input = [{ value: '9' }];
  await safe.updateDic('kind', input);
  assert.equal(safe.DIC.kind[0].value, 9);
  assert.equal(input[0].value, '9');
});
test('manual async formatter keeps an array until completion and normalizes its result', async () => {
  const future = deferred();
  const safe = fixture({ column: [{ prop: 'kind', dataType: 'number', dicFormatter: () => future.promise }] });
  safe.DIC.kind = [{ value: 2 }];
  const source = [{ value: '3' }];
  const pending = safe.updateDic('kind', source);
  assert.deepEqual(safe.DIC.kind, [{ value: 2 }]);
  assert.equal(safe.dicLoading, true);
  future.resolve([{ value: '4' }]);
  await pending;
  assert.deepEqual(safe.DIC.kind, [{ value: 4 }]);
  assert.equal(safe.dicLoading, false);
  assert.equal(source[0].value, '3');
});
test('a newer manual clear supersedes an unresolved async formatter', async () => {
  const future = deferred();
  const safe = fixture({ column: [{ prop: 'kind', dicFormatter: () => future.promise }] });
  const pending = safe.updateDic('kind', [{ value: 'old' }]);
  await flush();
  await safe.updateDic('kind', []);
  future.resolve([{ value: 'late' }]);
  assert.equal(await pending, null);
  assert.deepEqual(safe.DIC.kind, []);
  assert.equal(safe.dicLoading, false);
});
test('manual formatter rejection preserves the previous dictionary and reports its field', async () => {
  const error = new Error('format unavailable');
  const safe = fixture({ column: [{ prop: 'kind', dicFormatter: async () => { throw error; } }] });
  safe.DIC.kind = [{ value: 'kept' }];
  assert.equal(await safe.updateDic('kind', [{ value: 'new' }]), null);
  assert.deepEqual(safe.DIC.kind, [{ value: 'kept' }]);
  assert.equal(safe.events[0][0], 'dic-error');
  assert.equal(safe.events[0][1].prop, 'kind');
  assert.equal(safe.events[0][1].error, error);
  assert.equal(safe.dicLoading, false);
});
test('manual formatter failures after unmount or replacement are ignored', async () => {
  for (const unmount of [true, false]) {
    const future = deferred();
    const safe = fixture({ column: [{ prop: 'kind', dicFormatter: () => future.promise }] });
    safe.DIC.kind = [{ value: 'kept' }];
    const pending = safe.updateDic('kind', [{ value: 'new' }]);
    await flush();
    if (unmount) safe.unmount();
    else await safe.updateDic('kind', []);
    future.reject(new Error('obsolete'));
    assert.equal(await pending, null);
    assert.equal(safe.events.length, 0);
    assert.deepEqual(safe.DIC.kind, unmount ? [{ value: 'kept' }] : []);
  }
});
test('manual synchronous formatter exceptions are reported without escaping updateDic', async () => {
  const error = new Error('bad format');
  const safe = fixture({ column: [{ prop: 'kind', dicFormatter() { throw error; } }] });
  assert.equal(await safe.updateDic('kind', [{ value: 'new' }]), null);
  assert.equal(safe.events[0][1].error, error);
});
test('same-tick cancellation still observes an already-created formatter rejection', async () => {
  const future = deferred();
  const safe = fixture({ column: [{ prop: 'kind', dicFormatter: () => future.promise }] });
  const pending = safe.updateDic('kind', [{ value: 'old' }]);
  const cleared = safe.updateDic('kind', []);
  future.reject(new Error('cancelled before request start'));
  await Promise.all([pending, cleared]);
  assert.deepEqual(safe.DIC.kind, []);
  assert.equal(safe.events.length, 0);
});
test('late automatic batch preserves manual column and still fills unrelated columns', async () => {
  const first = deferred(), second = deferred();
  const safe = fixture({ column: [{ prop: 'kind', dicUrl: '/kind' }, { prop: 'other', dicUrl: '/other' }] }, 'form', request => request.url === '/kind' ? first.promise : second.promise);
  const pending = safe.handleLoadDic();
  await flush();
  await safe.updateDic('kind', [{ value: 'manual' }]);
  first.resolve({ data: [{ value: 'old' }] });
  second.resolve({ data: [{ value: 'other' }] });
  await pending;
  assert.equal(safe.DIC.kind[0].value, 'manual');
  assert.equal(safe.DIC.other[0].value, 'other');
  assert.equal(safe.dicLoading, false);
});
test('late local dicData function cannot overwrite manual clear', async () => {
  const future = deferred();
  const safe = fixture({ column: [{ prop: 'kind', dicData: () => future.promise }] });
  const pending = safe.handleLocalDic();
  await safe.updateDic('kind', []);
  future.resolve([{ value: 'old' }]);
  await pending;
  assert.deepEqual(safe.DIC.kind, []);
});
test('manual update invalidates in-flight dictionaries from another request source', async () => {
  const future = deferred();
  const column = { prop: 'kind', dicUrl: '/kind' };
  const safe = fixture({ column: [column] }, 'form', () => future.promise);
  const pending = safe.requestDic({ column }, 'form-cascader:kind');
  await flush();
  await safe.updateDic('kind', []);
  future.resolve({ data: [{ value: 'late' }] });
  assert.equal(await pending, null);
  assert.deepEqual(safe.DIC.kind, []);
});
test('invalidating a cleared parent drops stale child response and converges loading immediately', async () => {
  const future = deferred();
  const column = { prop: 'city', parentProp: 'province', dicUrl: '/city/{{key}}' };
  const safe = fixture({ column: [column] }, 'form', () => future.promise);
  safe.form = { province: 10 };
  const pending = safe.requestDic({ column }, 'form-cascader:city');
  await flush();
  safe.form.province = '';
  safe.invalidateDicRequest('form-cascader:city', 'city');
  assert.equal(safe.dicLoading, false);
  future.resolve({ data: [{ value: 'old' }] });
  assert.equal(await pending, null);
});
test('newer remote refresh can supersede a previous manual dictionary', async () => {
  const safe = fixture({ column: [{ prop: 'kind', dicUrl: '/kind' }] }, 'form', async () => ({ data: [{ value: 'new' }] }));
  await safe.updateDic('kind', [{ value: 'manual' }]);
  await safe.updateDic('kind');
  assert.equal(safe.DIC.kind[0].value, 'new');
});
test('newest request finishes loading while superseded network request remains pending', async () => {
  const first = deferred(), second = deferred();
  let count = 0;
  const column = { prop: 'kind', dicUrl: '/kind' };
  const safe = fixture({ column: [column] }, 'form', () => ++count === 1 ? first.promise : second.promise);
  const older = safe.requestDic({ column }, 'reload:kind');
  await flush();
  const newer = safe.requestDic({ column }, 'reload:kind');
  await flush();
  second.resolve({ data: [{ value: 'new' }] });
  assert.equal((await newer)[0].value, 'new');
  assert.equal(safe.dicLoading, false);
  first.resolve({ data: [{ value: 'old' }] });
  assert.equal(await older, null);
});
test('stale request failure is ignored while current errors emit dic-error', async () => {
  const future = deferred();
  const column = { prop: 'kind', dicUrl: '/kind' };
  const safe = fixture({ column: [column] }, 'form', () => future.promise);
  const pending = safe.requestDic({ column }, 'reload:kind');
  await flush();
  safe.invalidateDicRequest('reload:kind', 'kind');
  future.reject(new Error('old failure'));
  assert.equal(await pending, null);
  assert.equal(safe.events.length, 0);
  safe.$axios = () => Promise.reject(new Error('current failure'));
  assert.equal(await safe.requestDic({ column }, 'reload:kind'), null);
  assert.equal(safe.events[0][0], 'dic-error');
  assert.equal(safe.dicLoading, false);
});
test('unmounted requests neither apply data nor start new network calls', async () => {
  const future = deferred();
  let calls = 0;
  const column = { prop: 'kind', dicUrl: '/kind' };
  const safe = fixture({ column: [column] }, 'form', () => { calls++; return future.promise; });
  const pending = safe.handleLoadDic();
  await flush();
  safe.unmount();
  future.resolve({ data: [{ value: 'late' }] });
  assert.equal(await pending, null);
  assert.equal(safe.DIC.kind, undefined);
  assert.equal(await safe.requestDic({ column }), null);
  assert.equal(calls, 1);
});

test('a request invalidated before its microtask starts does not call the network', async () => {
  let calls = 0;
  const column = { prop: 'city', dicUrl: '/city' };
  const safe = fixture({ column: [column] }, 'form', async () => {
    calls++;
    return { data: [] };
  });
  const pending = safe.requestDic({ column }, 'form-cascader:city');
  safe.invalidateDicRequest('form-cascader:city', 'city');
  assert.equal(await pending, null);
  assert.equal(calls, 0);
  assert.equal(safe.dicLoading, false);
});
test('row-scoped dictionary preserves manual override until a subsequent refresh', async () => {
  const future = deferred();
  const column = { prop: 'kind', dicUrl: '/dict/{{category}}' };
  const safe = fixture({ column: [column] }, 'crud', () => future.promise);
  const row = { category: 1 };
  safe.data = [row];
  const pending = safe.handleLoadRowDic();
  await flush();
  await safe.updateDic('kind', [{ value: 'manual' }]);
  future.resolve({ data: [{ value: 'old' }] });
  await pending;
  assert.equal(safe.getRowDic(row, column)[0].value, 'manual');
  safe.$axios = async () => ({ data: [{ value: 'new' }] });
  await safe.handleLoadRowDic();
  assert.equal(safe.getRowDic(row, column)[0].value, 'new');
});
test('late cascader batch cannot overwrite a column explicitly invalidated by the caller', async () => {
  const future = deferred();
  const column = { prop: 'city', parentProp: 'province', dicUrl: '/city/{{key}}' };
  const safe = fixture({ column: [column] }, 'crud', () => future.promise);
  safe.data = [{ province: 1 }];
  const pending = safe.handleLoadCascaderDic();
  await flush();
  safe.invalidateDicRequest('form-cascader:city', 'city');
  future.resolve({ data: [{ value: 'old' }] });
  await pending;
  assert.equal(safe.cascaderDIC[0].city, undefined);
});
test('init clones nested input options while preserving function references', async () => {
  const control = () => ({});
  const option = { column: [{ prop: 'kind', control, dicData: [{ value: 'a' }], children: { column: [{ prop: 'nested' }] } }] };
  const safe = fixture(option);
  safe.init(false);
  assert.notEqual(safe.tableOption.column, option.column);
  assert.notEqual(safe.tableOption.column[0].children.column, option.column[0].children.column);
  assert.equal(safe.tableOption.column[0].control, control);
  safe.tableOption.column[0].display = false;
  safe.tableOption.column[0].dicData[0].value = 'changed';
  assert.equal(option.column[0].display, undefined);
  assert.equal(option.column[0].dicData[0].value, 'a');
  await flush();
});
