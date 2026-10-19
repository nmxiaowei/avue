const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');
const { renderer, hostNode, flush, deferred, vue } = require('./helpers/vue-renderer.cjs');

async function mountInputTable(t, { value = '', multiple = false, onLoad } = {}) {
  const source = createSourceLoader();
  const component = source.component('packages/element-plus/input-table/index.vue');
  const { cloneModel } = source.load('src/core/model.ts');
  const model = vue.ref(value);
  const instance = vue.ref();
  const loadErrors = [];
  const errors = [];
  const selectionCalls = [];
  const rowCalls = [];
  const Input = { methods: { blur() {} }, render: () => vue.h('input') };
  const Crud = {
    methods: {
      toggleSelection(rows, selected) { selectionCalls.push({ rows: cloneModel(rows), selected }); },
      setCurrentRow(row) { rowCalls.push(cloneModel(row)); },
    },
    render: () => vue.h('div'),
  };
  component.render = function () {
    return vue.h('div', [vue.h(Input, { ref: 'main' }), this.box ? vue.h(Crud, { ref: 'crud' }) : null]);
  };
  const app = renderer.createApp({
    render() {
      return vue.h(component, {
        ref: instance, modelValue: model.value, multiple, onLoad, type: 'table',
        'onUpdate:modelValue': value => { model.value = cloneModel(value); },
        onLoadError: error => loadErrors.push(error),
      });
    },
  });
  Object.assign(app.config.globalProperties,
    source.load('src/utils/util.ts'), source.load('src/utils/validate.ts'), { $AVUE: {} });
  app.config.errorHandler = error => errors.push(error);
  app.mount(hostNode('root'));
  let unmounted = false;
  const unmount = async () => {
    if (!unmounted) {
      unmounted = true;
      app.unmount();
      await flush();
    }
  };
  t.after(unmount);
  await flush();
  assert.deepEqual(errors, []);
  return { vm: instance.value, model, loadErrors, errors, selectionCalls, rowCalls, unmount };
}

function requests() {
  const calls = [];
  return {
    calls,
    onLoad(params, callback) { calls.push({ params, callback }); },
    get list() { return calls.filter(call => Object.hasOwn(call.params, 'page')); },
    get value() { return calls.filter(call => Object.hasOwn(call.params, 'value')); },
  };
}

async function open(input) {
  input.vm.box = true;
  await flush();
}

test('input-table keeps the latest list result and finishes loading while an older request remains pending', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { onLoad: pending.onLoad });
  await open(input);
  let firstDone = 0;
  let secondDone = 0;
  input.vm.onList({}, () => firstDone++);
  input.vm.onList({}, () => secondDone++);
  assert.equal(input.vm.loading, true);
  assert.equal(pending.list.length, 2);
  pending.list[1].callback({ total: 2, data: [{ value: 'B', label: 'Latest' }] });
  await flush();
  assert.equal(input.vm.loading, false);
  assert.equal(input.vm.page.total, 2);
  assert.deepEqual(input.vm.data, [{ value: 'B', label: 'Latest' }]);
  pending.list[0].callback({ total: 1, data: [{ value: 'A', label: 'Old' }] });
  await flush();
  assert.equal(input.vm.page.total, 2);
  assert.deepEqual(input.vm.data, [{ value: 'B', label: 'Latest' }]);
  assert.equal(firstDone, 0);
  assert.equal(secondDone, 1);
});

test('input-table passes isolated page and search snapshots to the callback loader', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { onLoad: pending.onLoad });
  await open(input);
  input.vm.page = { currentPage: 1, pageSize: 10 };
  input.vm.search = { term: 'First', nested: { flag: true } };
  input.vm.onList({});
  input.vm.page.currentPage = 2;
  input.vm.search.term = 'Second';
  input.vm.search.nested.flag = false;
  assert.deepEqual(pending.list[0].params, {
    page: { currentPage: 1, pageSize: 10 }, data: { term: 'First', nested: { flag: true } },
  });
  pending.list[0].params.page.pageSize = 99;
  pending.list[0].params.data.nested.flag = 'changed';
  assert.equal(input.vm.page.pageSize, 10);
  assert.equal(input.vm.search.nested.flag, false);
});

test('a queued multiple-selection restore cannot act on a newer list request', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { onLoad: pending.onLoad, multiple: true, value: [] });
  await open(input);
  input.vm.object = [{ value: 'B', label: 'Selected' }];
  input.vm.onList({});
  pending.list[0].callback({ total: 1, data: [{ value: 'B', label: 'Old page' }] });
  input.vm.onList({});
  await flush();
  assert.deepEqual(input.selectionCalls, []);
  pending.list[1].callback({ total: 1, data: [{ value: 'B', label: 'New page' }] });
  await flush();
  assert.deepEqual(input.selectionCalls, [{ rows: [{ value: 'B', label: 'New page' }], selected: true }]);
});

test('a queued single-selection restore cannot act on a newer list request', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { onLoad: pending.onLoad, value: 'B' });
  await open(input);
  input.vm.onList({});
  pending.list[0].callback({ total: 1, data: [{ value: 'B', label: 'Old page' }] });
  input.vm.onList({});
  await flush();
  assert.deepEqual(input.rowCalls, []);
  pending.list[1].callback({ total: 1, data: [{ value: 'B', label: 'New page' }] });
  await flush();
  assert.deepEqual(input.rowCalls, [{ value: 'B', label: 'New page' }]);
});

test('closing the dialog invalidates pending lists and queued selection restores', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { onLoad: pending.onLoad, multiple: true, value: [] });
  await open(input);
  input.vm.onList({});
  input.vm.box = false;
  await flush();
  assert.equal(input.vm.loading, false);
  pending.list[0].callback({ total: 1, data: [{ value: 'A' }] });
  await flush();
  assert.deepEqual(input.vm.data, []);
  assert.deepEqual(input.selectionCalls, []);
  await open(input);
  input.vm.onList({});
  pending.list[1].callback({ total: 1, data: [{ value: 'B' }] });
  input.vm.box = false;
  await flush();
  assert.deepEqual(input.selectionCalls, []);
  assert.deepEqual(input.errors, []);
});

test('unmount invalidates pending list results and queued selection restores', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { onLoad: pending.onLoad, multiple: true, value: [] });
  await open(input);
  input.vm.onList({});
  pending.list[0].callback({ total: 1, data: [{ value: 'A' }] });
  input.vm.onList({});
  await input.unmount();
  pending.list[1].callback({ total: 2, data: [{ value: 'B' }] });
  await flush();
  assert.deepEqual(input.vm.data, [{ value: 'A' }]);
  assert.equal(input.vm.page.total, 1);
  assert.deepEqual(input.selectionCalls, []);
  assert.deepEqual(input.errors, []);
});

test('value display resolves the latest value without an older response replacing object or active', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { value: 'A', onLoad: pending.onLoad });
  assert.equal(pending.value.length, 1);
  input.model.value = 'B';
  await flush();
  assert.equal(pending.value.length, 2);
  pending.value[1].callback([{ value: 'B', label: 'Bee' }]);
  await flush();
  pending.value[0].callback([{ value: 'A', label: 'Old' }]);
  await flush();
  assert.deepEqual(input.vm.object, [{ value: 'B', label: 'Bee' }]);
  assert.deepEqual(input.vm.active, [{ value: 'B', label: 'Bee' }]);
  assert.equal(input.vm.labelShow, 'Bee');
});

test('clearing the value invalidates an outstanding value display response', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { value: 'A', onLoad: pending.onLoad });
  input.model.value = '';
  await flush();
  pending.value[0].callback([{ value: 'A', label: 'Old' }]);
  await flush();
  assert.deepEqual(input.vm.object, []);
  assert.deepEqual(input.vm.active, []);
  assert.equal(input.vm.labelShow, '');
});

test('unmount prevents a pending value display response from changing selected objects', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { value: 'A', onLoad: pending.onLoad });
  await input.unmount();
  pending.value[0].callback([{ value: 'A', label: 'Old' }]);
  await flush();
  assert.deepEqual(input.vm.object, []);
  assert.deepEqual(input.vm.active, []);
  assert.deepEqual(input.errors, []);
});

test('value lookup receives a snapshot of array values', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { value: ['A'], multiple: true, onLoad: pending.onLoad });
  input.vm.text.push('B');
  await flush();
  assert.deepEqual(pending.value[0].params.value, ['A']);
  assert.deepEqual(pending.value[1].params.value, ['A', 'B']);
  pending.value[0].params.value.push('External');
  assert.deepEqual(input.vm.text, ['A', 'B']);
});

test('missing onLoad does not leave the list loading', async t => {
  const input = await mountInputTable(t);
  await open(input);
  input.vm.onList({});
  await flush();
  assert.equal(input.vm.loading, false);
  assert.deepEqual(input.loadErrors, []);
});

test('a closed dialog does not start list requests', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { onLoad: pending.onLoad });
  input.vm.onList({});
  await flush();
  assert.equal(pending.list.length, 0);
  assert.equal(input.vm.loading, false);
});

test('search completion after the dialog closes releases loading without starting a request', async t => {
  const pending = requests();
  const input = await mountInputTable(t, { onLoad: pending.onLoad });
  let completed = 0;
  input.vm.handleSearchChange({}, () => completed++);
  await flush();
  assert.equal(input.vm.loading, false);
  assert.equal(completed, 1);
  assert.equal(pending.list.length, 0);
});

for (const type of ['list', 'value']) {
  for (const mode of ['throw', 'reject']) {
    test(`${type} loader ${mode} emits load-error and clears list loading`, async t => {
      const error = new Error(`${type} ${mode}`);
      const input = await mountInputTable(t, {
        value: type === 'value' ? 'A' : '',
        onLoad(params, callback) {
          const requestType = Object.hasOwn(params, 'page') ? 'list' : 'value';
          if (requestType !== type) return callback([]);
          if (mode === 'throw') throw error;
          return Promise.reject(error);
        },
      });
      if (type === 'list') {
        await open(input);
        input.vm.onList({});
      }
      await flush();
      assert.equal(input.loadErrors.length, 1);
      assert.equal(input.loadErrors[0].type, type);
      assert.equal(input.loadErrors[0].error, error);
      assert.equal(input.vm.loading, false);
      assert.deepEqual(input.errors, []);
    });
  }
}

test('superseded list failures are silent and do not finish the current request', async t => {
  const first = deferred();
  const second = deferred();
  const list = [];
  const input = await mountInputTable(t, { onLoad(params, callback) {
    if (!Object.hasOwn(params, 'page')) return callback([]);
    list.push(callback);
    return list.length === 1 ? first.promise : second.promise;
  } });
  await open(input);
  input.vm.onList({});
  input.vm.onList({});
  first.reject(new Error('Old request failed'));
  await flush();
  assert.deepEqual(input.loadErrors, []);
  assert.equal(input.vm.loading, true);
  list[1]({ total: 1, data: [{ value: 'B' }] });
  second.resolve();
  await flush();
  assert.equal(input.vm.loading, false);
});

test('superseded value failures are silent after the selected value changes', async t => {
  const first = deferred();
  const second = deferred();
  const callbacks = [];
  const input = await mountInputTable(t, { value: 'A', onLoad(params, callback) {
    if (!Object.hasOwn(params, 'value')) return callback({ total: 0, data: [] });
    callbacks.push(callback);
    return callbacks.length === 1 ? first.promise : second.promise;
  } });
  input.model.value = 'B';
  await flush();
  first.reject(new Error('Old value failed'));
  await flush();
  assert.deepEqual(input.loadErrors, []);
  callbacks[1]([{ value: 'B', label: 'Bee' }]);
  second.resolve();
  await flush();
  assert.equal(input.vm.labelShow, 'Bee');
});

test('a successful Promise return does not replace the existing callback data contract', async t => {
  let listCallback;
  const input = await mountInputTable(t, { onLoad(params, callback) {
    if (!Object.hasOwn(params, 'page')) return callback([]);
    listCallback = callback;
    return Promise.resolve({ total: 9, data: [{ value: 'Promise result' }] });
  } });
  await open(input);
  input.vm.onList({});
  await flush();
  assert.deepEqual(input.vm.data, []);
  assert.notEqual(input.vm.page.total, 9);
  listCallback({ total: 1, data: [{ value: 'Callback result' }] });
  await flush();
  assert.deepEqual(input.vm.data, [{ value: 'Callback result' }]);
  assert.equal(input.vm.page.total, 1);
  assert.equal(input.vm.loading, false);
});
