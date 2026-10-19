const assert = require('node:assert/strict');
const test = require('node:test');
const { mountForm, flush, deferred } = require('./helpers/form-source.cjs');

async function formFor(t, options) {
  const form = await mountForm(options);
  t.after(() => form.unmount());
  return form;
}

function dictionaryRequests() {
  const requests = [];
  return {
    requests,
    axios(config) {
      const pending = deferred();
      requests.push({ ...config, ...pending });
      return pending.promise;
    },
    get(url) {
      const matching = requests.filter(request => request.url === url);
      assert.equal(matching.length, 1, `Expected one dictionary request for ${url}`);
      return matching[0];
    },
  };
}

function cascaderColumns(thirdLevel = false, extraChild = {}) {
  const columns = [
    { prop: 'province', type: 'select', cascader: ['city'] },
    { prop: 'city', type: 'select', dicUrl: '/cities/{{key}}', ...extraChild },
  ];
  if (thirdLevel) {
    columns[1].cascader = ['area'];
    columns.push({ prop: 'area', type: 'select', dicUrl: '/areas/{{key}}' });
  }
  return columns;
}

test('bind synchronizes nested values and field input in both directions', async t => {
  const form = await formFor(t, {
    value: { profile: { contact: { name: 'Alice' } } },
    option: { column: [{ prop: 'name', bind: 'profile.contact.name' }] },
  });
  assert.equal(form.model.value.name, 'Alice');
  form.vm.setFieldValue(form.vm.objectOption.name, 'Bob');
  await flush();
  assert.equal(form.model.value.profile.contact.name, 'Bob');
  form.model.value.profile.contact.name = 'Carol';
  await flush();
  assert.equal(form.vm.form.name, 'Carol');
  assert.equal(form.model.value.name, 'Carol');
  assert.deepEqual(form.warnings, []);
});

test('bind array paths preserve the model structure and prefer the bound external value', async t => {
  const form = await formFor(t, {
    value: { items: [{ name: 'Alice' }] },
    option: { column: [{ prop: 'name', bind: 'items[0].name' }] },
  });
  assert.equal(form.vm.form.name, 'Alice');
  assert.equal(Object.hasOwn(form.model.value, 'items[0]'), false);
  form.vm.setFieldValue(form.vm.objectOption.name, 'Bob');
  await flush();
  assert.equal(form.model.value.items[0].name, 'Bob');
  await form.replace({ items: [{ name: 'Carol' }], name: 'Stale alias' });
  assert.equal(form.vm.form.name, 'Carol');
  assert.equal(form.vm.form.items[0].name, 'Carol');
  assert.deepEqual(form.warnings, []);
});

test('editing only the parent model alias updates its unchanged bound value', async t => {
  const form = await formFor(t, {
    value: { profile: { name: 'Alice' } },
    option: { column: [{ prop: 'name', bind: 'profile.name' }] },
  });
  form.model.value.name = 'Bob';
  await flush();
  assert.equal(form.vm.form.name, 'Bob');
  assert.equal(form.vm.form.profile.name, 'Bob');
  assert.equal(form.model.value.name, 'Bob');
  assert.equal(form.model.value.profile.name, 'Bob');
  assert.deepEqual(form.warnings, []);
});

test('an alias-only replacement updates array bindings without losing sibling values', async t => {
  const form = await formFor(t, {
    value: { rows: [{ tags: ['A'], id: 1 }] },
    option: { column: [{ prop: 'tags', type: 'checkbox', bind: 'rows[0].tags' }] },
  });
  form.model.value.tags.push('B');
  await flush();
  assert.deepEqual(form.vm.form.rows[0].tags, ['A', 'B']);
  assert.deepEqual(form.model.value.rows[0].tags, ['A', 'B']);
  await form.replace({ tags: ['C'] });
  assert.deepEqual(form.vm.form.rows[0].tags, ['C']);
  assert.equal(form.vm.form.rows[0].id, 1);
  assert.deepEqual(form.model.value.tags, ['C']);
  assert.deepEqual(form.warnings, []);
});

test('bind uses a configured default when the nested field is absent', async t => {
  const form = await formFor(t, {
    option: { column: [{ prop: 'name', bind: 'profile.contact.name', value: 'Default' }] },
  });
  assert.equal(form.model.value.name, 'Default');
  assert.equal(form.model.value.profile.contact.name, 'Default');
});

test('an explicitly undefined bound value clears a stale alias during initialization', async t => {
  const form = await formFor(t, {
    value: { name: 'Stale', profile: { name: undefined, note: 'kept' } },
    option: { column: [{ prop: 'name', bind: 'profile.name', value: 'Default' }] },
  });
  assert.equal(form.vm.form.name, undefined);
  assert.equal(form.model.value.profile.name, undefined);
  assert.equal(form.model.value.profile.note, 'kept');
  form.config.value.column[0].label = 'New label';
  await flush();
  assert.equal(form.vm.form.name, undefined);
  assert.equal(form.model.value.profile.name, undefined);
});

test('explicit undefined array bindings are not restored from stale aliases', async t => {
  const form = await formFor(t, {
    value: { name: 'Stale', rows: [{ name: undefined, id: 1 }] },
    option: { column: [{ prop: 'name', bind: 'rows[0].name' }] },
  });
  assert.equal(form.vm.form.name, undefined);
  assert.equal(form.model.value.rows[0].name, undefined);
  assert.equal(form.model.value.rows[0].id, 1);
});

test('synchronous control applies during initial display', async t => {
  const form = await formFor(t, {
    value: { mode: 'hide' },
    option: { column: [
      { prop: 'mode', control: () => ({ target: { display: false } }) },
      { prop: 'target' },
    ] },
  });
  assert.equal(form.vm.objectOption.target.display, false);
  assert.equal(form.config.value.column[1].display, undefined, 'Control must not mutate the supplied option');
});

test('reinstalling form controls releases the previous watchers', async t => {
  let calls = 0;
  const form = await formFor(t, {
    option: { column: [
      { prop: 'mode', control: () => { calls++; return {}; } },
    ] },
  });
  form.vm.setControl();
  await flush();
  assert.equal(calls, 2);
  form.vm.setFieldValue(form.vm.objectOption.mode, 'Changed');
  await flush();
  assert.equal(calls, 3);
});

test('async control ignores an older result after the controlling value changes', async t => {
  const first = deferred();
  const second = deferred();
  const form = await formFor(t, {
    value: { mode: 'A' },
    option: { column: [
      { prop: 'mode', control: value => value === 'A' ? first.promise : second.promise },
      { prop: 'target' },
    ] },
  });
  form.vm.setFieldValue(form.vm.objectOption.mode, 'B');
  await flush();
  second.resolve({ target: { disabled: true, dicData: [{ value: 'B', label: 'Latest' }] } });
  await flush();
  first.resolve({ target: { disabled: false, dicData: [{ value: 'A', label: 'Stale' }] } });
  await flush();
  assert.equal(form.vm.objectOption.target.disabled, true);
  assert.deepEqual(form.vm.DIC.target, [{ value: 'B', label: 'Latest' }]);
  assert.deepEqual(form.controlErrors, []);
});

test('async control reports current rejection and suppresses stale rejection', async t => {
  const first = deferred();
  const second = deferred();
  const form = await formFor(t, {
    value: { mode: 'A' },
    option: { column: [
      { prop: 'mode', control: value => value === 'A' ? first.promise : second.promise },
      { prop: 'target' },
    ] },
  });
  form.vm.setFieldValue(form.vm.objectOption.mode, 'B');
  await flush();
  first.reject(new Error('Old request failed'));
  await flush();
  assert.equal(form.controlErrors.length, 0);
  const error = new Error('Current request failed');
  second.reject(error);
  await flush();
  assert.equal(form.controlErrors.length, 1);
  assert.equal(form.controlErrors[0].prop, 'mode');
  assert.equal(form.controlErrors[0].error, error);
});

test('a control response cannot apply after its source changes but before the watcher flushes', async t => {
  const first = deferred();
  const second = deferred();
  const form = await formFor(t, {
    value: { mode: 'A' },
    option: { column: [
      { prop: 'mode', control: value => value === 'A' ? first.promise : second.promise },
      { prop: 'target', disabled: false },
    ] },
  });
  first.resolve({ target: { disabled: true } });
  form.vm.setFieldValue(form.vm.objectOption.mode, 'B');
  await flush();
  assert.equal(form.vm.objectOption.target.disabled, false);
  second.resolve({ target: { disabled: false } });
  await flush();
  assert.equal(form.vm.objectOption.target.disabled, false);
});

test('control results cannot change a form after unmount', async () => {
  const pending = deferred();
  const form = await mountForm({
    option: { column: [
      { prop: 'mode', control: () => pending.promise },
      { prop: 'target', disabled: false },
    ] },
  });
  const target = form.vm.objectOption.target;
  const count = form.updates.length;
  await form.unmount();
  pending.resolve({ target: { disabled: true } });
  await flush();
  assert.equal(target.disabled, false);
  assert.equal(form.updates.length, count);
});

test('changing control configuration disposes the previous pending callback', async t => {
  const oldControl = deferred();
  let oldCalls = 0;
  let newCalls = 0;
  const form = await formFor(t, {
    option: { column: [
      { prop: 'mode', control: () => { oldCalls++; return oldControl.promise; } },
      { prop: 'target' },
    ] },
  });
  form.config.value = { column: [
    { prop: 'mode', control: () => { newCalls++; return { target: { disabled: true } }; } },
    { prop: 'target' },
  ] };
  await flush();
  assert.equal(form.vm.objectOption.target.disabled, true);
  oldControl.resolve({ target: { disabled: false } });
  await flush();
  assert.equal(form.vm.objectOption.target.disabled, true);
  form.vm.setFieldValue(form.vm.objectOption.mode, 'Updated');
  await flush();
  assert.equal(oldCalls, 1, 'Disposed control must not observe later edits');
  assert.equal(newCalls, 2, 'The new control must run on initialization and the later edit');
});

test('initial cascade dictionaries preserve detail values', async t => {
  const network = dictionaryRequests();
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1' },
    option: { column: cascaderColumns() }, axios: network.axios,
  });
  assert.equal(form.model.value.city, 'A1');
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'City A1' }] });
  await flush();
  assert.equal(form.model.value.city, 'A1');
  assert.equal(form.model.value.$city, 'City A1');
});

test('a detail replacement preserves the new child while changing its parent', async t => {
  const network = dictionaryRequests();
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1' },
    option: { column: cascaderColumns() }, axios: network.axios,
  });
  await form.replace({ province: 'B', city: 'B1' });
  assert.equal(form.model.value.city, 'B1');
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'City B1' }] });
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'City A1' }] });
  await flush();
  assert.equal(form.model.value.city, 'B1');
  assert.equal(form.model.value.$city, 'City B1');
  assert.deepEqual(form.vm.DIC.city, [{ value: 'B1', label: 'City B1' }]);
});

test('a user parent change clears the child before the first dictionary finishes', async t => {
  const network = dictionaryRequests();
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1' },
    option: { column: cascaderColumns() }, axios: network.axios,
  });
  form.vm.setFieldValue(form.vm.objectOption.province, 'B');
  await flush();
  assert.equal(form.model.value.city, '');
  assert.deepEqual(form.vm.DIC.city, []);
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'City B1' }] });
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'City A1' }] });
  await flush();
  assert.equal(form.model.value.city, '');
  assert.deepEqual(form.vm.DIC.city, [{ value: 'B1', label: 'City B1' }]);
});

test('clearing a parent prevents an older dictionary from restoring child values', async t => {
  const network = dictionaryRequests();
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1' },
    option: { column: cascaderColumns(false, { cascaderIndex: 0 }) }, axios: network.axios,
  });
  form.vm.setFieldValue(form.vm.objectOption.province, '');
  await flush();
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'City A1' }] });
  await flush();
  assert.equal(form.model.value.city, '');
  assert.deepEqual(form.vm.DIC.city, []);
  assert.equal(form.vm.dicLoading, false);
});

test('a user parent change recursively clears all descendants and their requests', async t => {
  const network = dictionaryRequests();
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1', area: 'A11' },
    option: { column: cascaderColumns(true) }, axios: network.axios,
  });
  form.vm.setFieldValue(form.vm.objectOption.province, 'B');
  await flush();
  assert.equal(form.model.value.city, '');
  assert.equal(form.model.value.area, '');
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'Old city' }] });
  network.get('/areas/A1').resolve({ data: [{ value: 'A11', label: 'Old area' }] });
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'New city' }] });
  await flush();
  assert.equal(form.model.value.city, '');
  assert.equal(form.model.value.area, '');
  assert.deepEqual(form.vm.DIC.area, []);
  assert.equal(network.requests.some(request => request.url === '/areas/'), false);
});

test('cascaderIndex outside the returned dictionary leaves the child empty', async t => {
  const network = dictionaryRequests();
  const form = await formFor(t, {
    value: { province: 'A' },
    option: { column: cascaderColumns(false, { cascaderIndex: 9 }) }, axios: network.axios,
  });
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'City A1' }] });
  await flush();
  assert.equal(form.model.value.city, '');
  assert.deepEqual(form.dictionaryErrors, []);
  assert.deepEqual(form.warnings, []);
});

test('a valid cascaderIndex automatically selects descendants through all three levels', async t => {
  const network = dictionaryRequests();
  const columns = cascaderColumns(true, { cascaderIndex: 0 });
  columns[2].cascaderIndex = 0;
  const form = await formFor(t, {
    value: { province: 'A' }, option: { column: columns }, axios: network.axios,
  });
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'City A1' }] });
  await flush();
  assert.equal(form.model.value.city, 'A1');
  network.get('/areas/A1').resolve({ data: [{ value: 'A11', label: 'Area A11' }] });
  await flush();
  assert.equal(form.model.value.area, 'A11');
  assert.equal(form.model.value.$city, 'City A1');
  assert.equal(form.model.value.$area, 'Area A11');
  assert.deepEqual(form.dictionaryErrors, []);
});

test('an explicitly emptied dictionary removes its previous label', async t => {
  const form = await formFor(t, {
    value: { choice: 'A' },
    option: { column: [{ prop: 'choice', type: 'select', dicData: [{ value: 'A', label: 'Alpha' }] }] },
  });
  assert.equal(form.model.value.$choice, 'Alpha');
  await form.vm.updateDic('choice', []);
  await flush();
  assert.equal(form.model.value.choice, 'A');
  assert.equal(Object.hasOwn(form.model.value, '$choice'), false);
});

test('dictionary labels support zero and false values', async t => {
  const form = await formFor(t, {
    value: { zero: 'zero', bool: 'bool' },
    option: { column: [
      { prop: 'zero', type: 'select', dicData: [{ value: 'zero', label: 0 }] },
      { prop: 'bool', type: 'select', dicData: [{ value: 'bool', label: false }] },
    ] },
  });
  assert.equal(form.model.value.$zero, '0');
  assert.equal(form.model.value.$bool, 'false');
});

test('dictionary formatters may return zero or false labels', async t => {
  const form = await formFor(t, {
    value: { zero: 'A', bool: 'A' },
    option: { column: [
      { prop: 'zero', formatter: () => 0, dicData: [{ value: 'A', label: 'Alpha' }] },
      { prop: 'bool', formatter: () => false, dicData: [{ value: 'A', label: 'Alpha' }] },
    ] },
  });
  assert.equal(form.model.value.$zero, 0);
  assert.equal(form.model.value.$bool, false);
});

test('filterNull does not discard input into an initially empty bound field', async t => {
  const form = await formFor(t, {
    option: { filterNull: true, column: [{ prop: 'name', bind: 'profile.name' }] },
  });
  assert.equal(Object.hasOwn(form.model.value, 'name'), false);
  form.vm.setFieldValue(form.vm.objectOption.name, 'Alice');
  await flush();
  assert.equal(form.model.value.name, 'Alice');
  assert.equal(form.model.value.profile.name, 'Alice');
  assert.deepEqual(form.warnings, []);
});

test('a default bound field remains editable after filterNull removes its empty output', async t => {
  const form = await formFor(t, {
    option: { filterNull: true, column: [{ prop: 'name', bind: 'profile.name', value: 'Default' }] },
  });
  assert.equal(form.model.value.profile.name, 'Default');
  form.vm.setFieldValue(form.vm.objectOption.name, '');
  await flush();
  assert.equal(Object.hasOwn(form.model.value, 'name'), false);
  form.vm.setFieldValue(form.vm.objectOption.name, 'New value');
  await flush();
  assert.equal(form.model.value.name, 'New value');
  assert.equal(form.model.value.profile.name, 'New value');
  assert.deepEqual(form.warnings, []);
});

test('filterNull preserves array binding edits through empty and populated states', async t => {
  const form = await formFor(t, {
    option: { filterNull: true, column: [{ prop: 'tags', type: 'checkbox', bind: 'rows[0].tags' }] },
  });
  assert.equal(Object.hasOwn(form.model.value, 'tags'), false);
  form.vm.setFieldValue(form.vm.objectOption.tags, ['A', 'B']);
  await flush();
  assert.deepEqual(form.model.value.tags, ['A', 'B']);
  assert.deepEqual(form.model.value.rows[0].tags, ['A', 'B']);
  form.vm.setFieldValue(form.vm.objectOption.tags, []);
  await flush();
  assert.equal(Object.hasOwn(form.model.value, 'tags'), false);
  form.vm.setFieldValue(form.vm.objectOption.tags, ['C']);
  await flush();
  assert.deepEqual(form.model.value.tags, ['C']);
  assert.deepEqual(form.model.value.rows[0].tags, ['C']);
  assert.equal(Object.hasOwn(form.model.value, 'rows[0]'), false);
  assert.deepEqual(form.warnings, []);
});

test('filterNull and control string normalization remain stable when the source is cleared', async t => {
  let calls = 0;
  const form = await formFor(t, {
    value: { source: ' A ' },
    option: { filterNull: true, column: [
      { prop: 'source', control: (value, model) => {
        calls++;
        model.source = (value || '').trim();
        model.derived = model.source;
        return { derived: { display: !!model.source } };
      } },
      { prop: 'derived' },
    ] },
  });
  assert.equal(form.model.value.source, 'A');
  assert.equal(form.model.value.derived, 'A');
  form.vm.setFieldValue(form.vm.objectOption.source, ' B ');
  await flush();
  assert.equal(form.model.value.source, 'B');
  assert.equal(form.model.value.derived, 'B');
  form.vm.setFieldValue(form.vm.objectOption.source, '');
  await flush();
  assert.equal(Object.hasOwn(form.model.value, 'source'), false);
  assert.equal(Object.hasOwn(form.model.value, 'derived'), false);
  assert.equal(form.vm.objectOption.derived.display, false);
  assert.ok(calls < 8, 'Idempotent normalization must settle without recursive control calls');
});

test('control can normalize its own array source without repeated equal-value callbacks', async t => {
  let calls = 0;
  const form = await formFor(t, {
    value: { ids: [1, 1, 2] },
    option: { filterNull: true, column: [{ prop: 'ids', type: 'checkbox', control: (value, model) => {
      calls++;
      model.ids = [...new Set(value || [])];
      return {};
    } }] },
  });
  assert.deepEqual(form.model.value.ids, [1, 2]);
  form.vm.setFieldValue(form.vm.objectOption.ids, [3, 3, 4]);
  await flush();
  assert.deepEqual(form.model.value.ids, [3, 4]);
  form.vm.setFieldValue(form.vm.objectOption.ids, []);
  await flush();
  assert.equal(Object.hasOwn(form.model.value, 'ids'), false);
  assert.ok(calls < 8, 'Recreating an equal array must not keep invoking control');
});

test('control can normalize its own object source without repeated equal-value callbacks', async t => {
  let calls = 0;
  const form = await formFor(t, {
    value: { source: { name: ' Alice ', enabled: true } },
    option: { column: [{ prop: 'source', control: (value, model) => {
      calls++;
      model.source = { ...value, name: value.name.trim() };
      return {};
    } }] },
  });
  assert.deepEqual(form.model.value.source, { name: 'Alice', enabled: true });
  form.vm.setFieldValue(form.vm.objectOption.source, { name: ' Bob ', enabled: false });
  await flush();
  assert.deepEqual(form.model.value.source, { name: 'Bob', enabled: false });
  assert.ok(calls < 6, 'Recreating an equal object must not keep invoking control');
});

test('control may change another field on the parent model without reverting the current input', async t => {
  let parentModel;
  const values = [];
  const form = await formFor(t, {
    value: { source: 'A', target: 'a' },
    option: { column: [
      { prop: 'source', control: value => {
        values.push(value);
        if (parentModel) parentModel.value.target = value.toLowerCase();
        return {};
      } },
      { prop: 'target' },
    ] },
  });
  parentModel = form.model;
  form.vm.setFieldValue(form.vm.objectOption.source, 'B');
  await flush();
  assert.deepEqual(form.model.value, { source: 'B', target: 'b' });
  assert.deepEqual(form.vm.form, { source: 'B', target: 'b' });
  assert.deepEqual(values, ['A', 'B'], 'An unchanged old parent source must not be replayed');
  form.vm.setFieldValue(form.vm.objectOption.source, 'C');
  await flush();
  assert.deepEqual(form.model.value, { source: 'C', target: 'c' });
});
