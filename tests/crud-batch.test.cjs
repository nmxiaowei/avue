const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader, uiComponentMock } = require('./helpers/source-loader.cjs');
const { renderer, hostNode, flush, deferred, vue } = require('./helpers/vue-renderer.cjs');

const source = createSourceLoader();
const batch = source.load('src/core/crud-batch.ts');
const { cloneModel } = source.load('src/core/model.ts');
const column = (prop, extra = {}) => ({ prop, label: prop, ...extra });

test('batch snapshots preserve typed row keys, originals and mutable value isolation', () => {
  const date = new Date('2026-10-19T00:00:00Z');
  const original = [{ id: 0, enabled: false, values: [1], date }, { id: false }, { id: '0' }];
  const entries = batch.snapshotBatchRows(original);
  assert.deepEqual(entries.map(entry => entry.key), [0, false, '0']);
  original[0].values.push(2);
  assert.deepEqual(entries[0].original.values, [1]);
  entries[0].original.date.setUTCFullYear(2020);
  assert.equal(date.getUTCFullYear(), 2026);
});

test('batch blocks missing, duplicate and unsuitable keys before submitting', () => {
  for (const [rows, code] of [
    [[], 'noSelection'], [[{ name: 'Missing' }], 'missingKey'],
    [[{ id: 1 }, { id: 1 }], 'duplicateKey'], [[{ id: NaN }], 'invalidKey'],
    [[{ id: {} }], 'invalidKey'], [[{ id: '' }], 'missingKey'],
  ]) assert.throws(() => batch.snapshotBatchRows(rows), error => error.code === code);
  assert.equal(batch.snapshotBatchRows([{ uuid: 'A' }], 'uuid')[0].key, 'A');
});

test('batch fields exclude identity, readonly, explicitly disabled and complex fields', () => {
  const columns = [
    column('id'), column('name'), column('locked', { readonly: true }),
    column('disabled', { disabled: true }), column('edit', { editDisabled: true }),
    column('hidden', { batchEdit: false }), column('files', { type: 'upload' }),
    column('rows', { type: 'dynamic' }), column('custom', { render: () => {} }),
    { label: 'Group', children: [column('grouped'), column('groupLocked', { readonly: true })] },
  ];
  assert.deepEqual(batch.getBatchEditColumns(columns).map(item => item.prop), ['name', 'grouped']);
});

test('only selected fields change; empty, zero, false, array and Date values retain their types', () => {
  const date = new Date('2026-10-20T12:00:00Z');
  const columns = ['empty', 'count', 'enabled', 'tags', 'date'].map(prop => column(prop));
  const patch = batch.createBatchPatch({ empty: '', count: 0, enabled: false, tags: ['A'], date, ignored: 'changed' }, columns.map(c => c.prop), columns);
  const original = { id: 1, ignored: 'Original', count: 3 };
  const row = batch.mergeBatchRow(original, patch, columns.map(c => c.prop), columns);
  assert.equal(row.ignored, 'Original');
  assert.equal(row.empty, '');
  assert.equal(row.count, 0);
  assert.equal(row.enabled, false);
  assert.deepEqual(row.tags, ['A']);
  assert.equal(row.date.getTime(), date.getTime());
  row.tags.push('B');
  row.date.setUTCFullYear(2020);
  assert.deepEqual(patch.tags, ['A']);
  assert.equal(date.getUTCFullYear(), 2026);
  assert.deepEqual(original, { id: 1, ignored: 'Original', count: 3 });
});

test('batch binds write deep paths while preserving unrelated nested siblings', () => {
  const columns = [column('city', { bind: 'address.city' }), column('tag', { bind: 'rows[0].tag' })];
  const patch = batch.createBatchPatch({ city: '', tag: false }, ['city', 'tag'], columns);
  const original = { id: 1, address: { city: 'Old', postcode: '123' }, rows: [{ tag: true, note: 'Keep' }] };
  const row = batch.mergeBatchRow(original, patch, ['city', 'tag'], columns);
  assert.deepEqual(row.address, { city: '', postcode: '123' });
  assert.deepEqual(row.rows, [{ tag: false, note: 'Keep' }]);
  assert.equal(row.city, '');
  assert.equal(row.tag, false);
  assert.equal(original.address.city, 'Old');
  assert.equal(Object.hasOwn(row, 'rows[0]'), false);
});

test('batch refuses unknown selected fields and unspecified patch values', () => {
  assert.throws(() => batch.createBatchPatch({}, [], [column('name')]), error => error.code === 'noFields');
  assert.throws(() => batch.createBatchPatch({ name: 'A' }, ['unknown'], [column('name')]), error => error.code === 'noFields' || error.code === 'invalidFields');
  assert.throws(() => batch.createBatchPatch({}, ['name'], [column('name')]), error => error.code === 'missingValue');
});

test('preview validates complete merged rows including unselected fields and cross-field dependencies', async () => {
  const columns = [
    column('amount', { rules: [{ type: 'number', required: true }, {
      validator(_rule, value, callback, row) { callback(value > row.limit ? new Error('Exceeds row limit') : undefined); },
    }] }),
    column('requiredName', { rules: [{ required: true, message: 'Name required' }] }),
  ];
  const entries = batch.snapshotBatchRows([{ id: 1, amount: 1, limit: 10, requiredName: 'A' }, { id: 2, amount: 1, limit: 2, requiredName: '' }]);
  const preview = await batch.previewBatchRows(entries, { amount: 5 }, ['amount'], columns);
  assert.deepEqual(preview.rows[0].errors, []);
  assert.deepEqual(preview.rows[1].errors.map(error => error.prop).sort(), ['amount', 'requiredName']);
  assert.equal(preview.rows[1].row.limit, 2);
  assert.equal(entries[1].original.amount, 1);
});

test('preview localizes implicit required errors while preserving configured rule messages', async () => {
  const columns = [column('name', { required: true }), column('code', { rules: [{ required: true, message: 'Custom required' }] })];
  const result = await batch.previewBatchRows(batch.snapshotBatchRows([{ id: 1 }]), { name: '', code: '' },
    ['name', 'code'], columns, columns, { requiredMessage: field => `${field.label}不能为空` });
  assert.deepEqual(result.rows[0].errors, [{ prop: 'name', message: 'name不能为空' }, { prop: 'code', message: 'Custom required' }]);
});

test('failure results match typed keys strictly and never silently mark unknown or duplicate keys', () => {
  const entries = batch.snapshotBatchRows([{ id: 1 }, { id: '1' }, { id: 0 }]);
  const outcome = batch.resolveBatchResult(entries, { failures: [{ key: '1', message: 'Failed' }] });
  assert.deepEqual(outcome.succeeded, [1, 0]);
  assert.deepEqual(outcome.pending.map(entry => entry.key), ['1']);
  for (const failures of [[{ key: 99 }], [{ key: 1 }, { key: 1 }], [{}], 'invalid']) {
    assert.throws(() => batch.resolveBatchResult(entries, { failures }), error => error.code === 'invalidResponse');
  }
  assert.equal(batch.resolveBatchResult(entries).pending.length, 0);
});

async function mountBatch(t, { rows = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }], columns = [column('name')],
  columnTree, method, listener, realForm = false, globalFormOptions = {}, validationConcurrency } = {}) {
  const loader = createSourceLoader({ resolveMock: uiComponentMock });
  const component = loader.component('packages/element-plus/crud/dialog/dialog-batch.vue');
  if (realForm) {
    const form = loader.component('packages/element-plus/form/index.vue');
    const surface = { methods: { clearValidate() {}, validate(callback) { callback(true, {}); } }, render: () => vue.h('form') };
    form.render = function () { return vue.h(surface, { ref: 'form' }); };
    component.render = function () {
      return this.box && this.selectedProps.length ? vue.h(form, {
        ref: 'patchEditor', option: this.formOption, modelValue: this.patchForm,
        'onUpdate:modelValue': this.handlePatchChange,
      }) : vue.h('div');
    };
  } else component.render = () => vue.h('div');
  const instance = vue.ref();
  const emitted = [];
  const errors = [];
  const crud = vue.reactive({
    tableSelect: rows, data: rows, propOption: columns, columnOption: columnTree, rowKey: 'id', DIC: {}, size: 'small',
    tableOption: { column: columnTree, batchEditMethod: method, batchEditOptions: { validationConcurrency } },
    $: { vnode: { props: { onBatchSubmit: listener } } },
    $emit(name, ...args) {
      emitted.push({ name, args });
      if (name === 'batch-submit') {
        for (const handler of Array.isArray(listener) ? listener : [listener]) {
          if (typeof handler === 'function') handler(...args);
        }
      }
    },
  });
  const app = renderer.createApp({ render: () => vue.h(component, { ref: instance }) });
  app.provide('crud', crud);
  Object.assign(app.config.globalProperties, loader.load('src/utils/util.ts'), loader.load('src/utils/validate.ts'), {
    $AVUE: { optionValidate: false, formOption: globalFormOptions },
    $axios: () => Promise.resolve({ data: [] }),
  });
  app.config.errorHandler = error => errors.push(error);
  app.mount(hostNode('root'));
  let unmounted = false;
  const unmount = async () => { if (!unmounted) { unmounted = true; app.unmount(); await flush(); } };
  t.after(unmount);
  await flush();
  instance.value.handleShow();
  await flush();
  return { vm: instance.value, crud, emitted, errors, unmount };
}

async function prepare(input, props = ['name'], patch = { name: 'Updated' }) {
  input.vm.handleFieldsChange(props);
  input.vm.handlePatchChange(patch);
  assert.equal(await input.vm.handlePreview(), true);
  await flush();
}

test('field selection initializes type-safe empty patch values and keeps edits while adding fields', async t => {
  const input = await mountBatch(t, { columns: [
    column('count', { type: 'number', required: true, value: 99 }),
    column('tags', { type: 'select', multiple: true, bind: 'profile.tags', rules: [{ required: true }], dicUrl: '/dictionary' }),
    column('enabled', { type: 'switch' }),
  ] });
  input.crud.DIC.tags = [{ label: 'A', value: 'A' }];
  input.vm.handleFieldsChange(['count', 'tags']);
  assert.equal(Object.hasOwn(input.vm.patchForm, 'count'), true);
  assert.equal(input.vm.patchForm.count, undefined);
  assert.deepEqual(input.vm.patchForm.tags, []);
  input.vm.handlePatchChange({ count: 0, tags: ['A'] });
  input.vm.handleFieldsChange(['count', 'tags', 'enabled']);
  assert.equal(input.vm.patchForm.count, 0);
  assert.deepEqual(input.vm.patchForm.tags, ['A']);
  const tags = input.vm.formOption.column.find(field => field.prop === 'tags');
  assert.deepEqual(tags.dicData, [{ label: 'A', value: 'A' }]);
  assert.equal(tags.bind, undefined);
  assert.equal(tags.rules, undefined);
  assert.equal(tags.dicUrl, undefined);
  assert.equal(input.vm.formOption.column[0].required, undefined);
  assert.notEqual(input.vm.rowIdentity({ key: 0 }), input.vm.rowIdentity({ key: '0' }));
  assert.notEqual(input.vm.rowIdentity({ key: false }), input.vm.rowIdentity({ key: 'false' }));
});

test('dialog method submission isolates snapshots and prefers the method over event listeners', async t => {
  const calls = [];
  const input = await mountBatch(t, { method: async (rows, patch, context) => {
    calls.push({ rows: cloneModel(rows), patch: cloneModel(patch), context: cloneModel(context) });
    rows[0].name = 'Handler mutation';
    patch.name = 'Handler mutation';
    context.originals[0].name = 'Handler mutation';
  }, listener: () => { throw new Error('Method should take precedence'); } });
  await prepare(input);
  input.crud.tableSelect[0].name = 'Changed after opening';
  input.vm.handleSubmit();
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].context.originals[0].name, 'A');
  assert.equal(calls[0].rows[0].name, 'Updated');
  assert.equal(input.vm.patchForm.name, 'Updated');
  assert.equal(input.crud.data[0].name, 'Changed after opening');
  assert.equal(input.crud.data[1].name, 'B');
  assert.equal(input.vm.box, false);
  assert.equal(input.emitted.filter(event => event.name === 'batch-success').length, 1);
  assert.deepEqual(input.errors, []);
});

test('partial failures retain only failed rows and retries never resubmit successful rows', async t => {
  const calls = [];
  const input = await mountBatch(t, { method: async (rows, patch, context) => {
    calls.push({ rows, patch, context });
    return calls.length === 1 ? { failures: [{ key: 2, message: 'Try again' }] } : undefined;
  } });
  await prepare(input);
  input.vm.handleSubmit();
  await flush();
  assert.equal(input.vm.box, true);
  assert.deepEqual(input.vm.entries.map(entry => entry.key), [2]);
  assert.equal(input.vm.failures[0].message, 'Try again');
  assert.equal(input.vm.retryLocked, true);
  input.vm.handlePatchChange({ name: 'Must not replace committed patch' });
  input.vm.handleSubmit();
  await flush();
  assert.deepEqual(calls.map(call => call.context.keys), [[1, 2], [2]]);
  assert.deepEqual(calls[1].rows, [{ id: 2, name: 'Updated' }]);
  assert.equal(calls[1].context.attempt, 2);
  assert.equal(input.vm.box, false);
  assert.deepEqual(input.crud.data.map(row => row.name), ['A', 'B']);
});

test('event submission supports callback listeners, retries failures and ignores duplicate completion', async t => {
  const calls = [];
  const input = await mountBatch(t, { listener: [(...args) => calls.push(args)] });
  await prepare(input);
  input.vm.handleSubmit();
  input.vm.handleSubmit();
  assert.equal(calls.length, 1);
  assert.equal(input.vm.busy, true);
  calls[0][3](new Error('Network unavailable'));
  await flush();
  assert.equal(input.vm.busy, false);
  assert.equal(input.vm.entries.length, 2);
  input.vm.handleSubmit();
  assert.equal(calls.length, 2);
  calls[0][2]();
  assert.equal(input.vm.busy, true, 'An older done callback cannot finish the retry');
  calls[1][2]();
  calls[1][3](new Error('Late failure'));
  await flush();
  assert.equal(input.vm.box, false);
  assert.equal(input.emitted.filter(event => event.name === 'batch-success').length, 1);
});

test('missing submission handler fails immediately without getting stuck busy', async t => {
  const input = await mountBatch(t);
  await prepare(input);
  input.vm.handleSubmit();
  assert.equal(input.vm.errorCode, 'noHandler');
  assert.equal(input.vm.busy, false);
  assert.equal(input.emitted.length, 0);
});

test('synchronous and rejected service failures stop loading and allow retry with error codes kept out of translation keys', async t => {
  for (const asynchronous of [false, true]) {
    let calls = 0;
    const failure = Object.assign(new Error('Network unavailable'), { code: 'ECONNRESET' });
    const input = await mountBatch(t, { method: () => {
      if (++calls > 1) return Promise.resolve();
      if (asynchronous) return Promise.reject(failure);
      throw failure;
    } });
    await prepare(input);
    input.vm.handleSubmit();
    await flush();
    assert.equal(input.vm.busy, false);
    assert.equal(input.vm.errorCode, 'requestFailed');
    assert.equal(input.vm.errorDetail, 'Network unavailable');
    assert.deepEqual(input.vm.failures.map(row => row.message), ['Network unavailable', 'Network unavailable']);
    assert.equal(input.vm.entries.length, 2);
    input.vm.handleSubmit();
    await flush();
    assert.equal(calls, 2);
    assert.equal(input.vm.box, false);
  }
});

test('validation failures are displayed per row and prevent submission', async t => {
  let calls = 0;
  const input = await mountBatch(t, { method: async () => { calls++; }, columns: [column('name', { rules: [{ required: true, message: 'Required' }] })] });
  input.vm.handleFieldsChange(['name']);
  input.vm.handlePatchChange({ name: '' });
  assert.equal(await input.vm.handlePreview(), false);
  assert.equal(input.vm.preview.length, 2);
  assert.equal(input.vm.preview[0].errors[0].message, 'Required');
  input.vm.handleSubmit();
  assert.equal(calls, 0);
});

test('unknown failure keys preserve pending rows and do not announce success', async t => {
  const input = await mountBatch(t, { method: async () => ({ failures: [{ key: '2', message: 'Wrong type' }] }) });
  await prepare(input);
  input.vm.handleSubmit();
  await flush();
  assert.equal(input.vm.errorCode, 'invalidResponse');
  assert.deepEqual(input.vm.entries.map(entry => entry.key), [1, 2]);
  assert.equal(input.emitted.filter(event => event.name === 'batch-success').length, 0);
});

test('closing or unmounting invalidates pending submissions without changing parent rows', async t => {
  for (const action of ['close', 'unmount']) {
    const future = deferred();
    const input = await mountBatch(t, { method: () => future.promise });
    await prepare(input);
    input.vm.handleSubmit();
    if (action === 'close') input.vm.handleClose();
    else await input.unmount();
    future.resolve({ failures: [] });
    await flush();
    assert.equal(input.emitted.filter(event => event.name === 'batch-success').length, 0);
    assert.deepEqual(input.crud.data.map(row => row.name), ['A', 'B']);
    assert.equal(input.vm.busy, false);
  }
});

test('reopening with a different selection ignores completion from the previous dialog session', async t => {
  const future = deferred();
  const input = await mountBatch(t, { method: () => future.promise });
  await prepare(input);
  input.vm.handleSubmit();
  input.vm.handleClose();
  await flush();
  input.crud.tableSelect = [{ id: 3, name: 'New selection' }];
  input.vm.handleShow();
  await prepare(input);
  future.resolve();
  await flush();
  assert.equal(input.vm.box, true);
  assert.deepEqual(input.vm.entries.map(entry => entry.key), [3]);
  assert.equal(input.vm.preview[0].row.name, 'Updated');
  assert.equal(input.emitted.filter(event => event.name === 'batch-success').length, 0);
});

test('closing during row validation prevents an obsolete preview from reopening the dialog', async t => {
  const future = deferred();
  const input = await mountBatch(t, { columns: [column('name', { rules: [{ asyncValidator: () => future.promise }] })] });
  input.vm.handleFieldsChange(['name']);
  input.vm.handlePatchChange({ name: 'Updated' });
  const pending = input.vm.handlePreview();
  input.vm.handleClose();
  future.resolve();
  await pending;
  assert.equal(input.vm.box, false);
  assert.equal(input.vm.previewReady, false);
  assert.deepEqual(input.vm.preview, []);
});

test('a same-tick permission change invalidates a prepared submission', async t => {
  let calls = 0;
  const input = await mountBatch(t, { method: async () => { calls++; } });
  await prepare(input);
  input.crud.propOption[0].readonly = true;
  input.vm.handleSubmit();
  await flush();
  assert.equal(calls, 0);
  assert.equal(input.vm.previewReady, false);
  assert.deepEqual(input.vm.selectedProps, []);
  assert.deepEqual(input.vm.columns, []);
});

test('changing a binding requires selecting fields again and validates the new destination', async t => {
  const input = await mountBatch(t, { columns: [column('name', { bind: 'profile.name' })],
    rows: [{ id: 1, profile: { name: 'Old profile' }, account: { name: 'Old account', note: 'Keep' } }] });
  await prepare(input);
  input.crud.propOption[0].bind = 'account.name';
  assert.equal(await input.vm.handlePreview(), false);
  await flush();
  assert.equal(input.vm.previewReady, false);
  assert.deepEqual(input.vm.selectedProps, []);
  await prepare(input);
  assert.equal(input.vm.preview[0].row.account.name, 'Updated');
  assert.equal(input.vm.preview[0].row.account.note, 'Keep');
  assert.equal(input.vm.preview[0].row.profile.name, 'Old profile');
});

test('changed rules discard pending asynchronous validation rather than publishing a stale preview', async t => {
  const future = deferred();
  let calls = 0;
  const input = await mountBatch(t, {
    rows: Array.from({ length: 8 }, (_, id) => ({ id, name: 'Original' })),
    columns: [column('name', { rules: [{ asyncValidator: () => { calls++; return future.promise; } }] })],
  });
  input.vm.handleFieldsChange(['name']);
  input.vm.handlePatchChange({ name: 'Updated' });
  const pending = input.vm.handlePreview();
  input.crud.propOption[0].rules = [{ validator: () => new Error('New rule rejects value') }];
  future.resolve();
  assert.equal(await pending, false);
  await flush();
  assert.equal(input.vm.previewReady, false);
  assert.equal(input.vm.validating, false);
  assert.deepEqual(input.vm.preview, []);
  assert.equal(calls, 4);
});

test('dictionary and dictionary property changes invalidate an already validated patch', async t => {
  for (const change of [
    crud => { crud.DIC.name = [{ label: 'Replacement', value: 'new' }]; },
    crud => { crud.tableOption.props = { label: 'title', value: 'code' }; },
  ]) {
    let calls = 0;
    const input = await mountBatch(t, { method: async () => { calls++; } });
    await prepare(input);
    change(input.crud);
    input.vm.handleSubmit();
    await flush();
    assert.equal(calls, 0);
    assert.equal(input.vm.previewReady, false);
    assert.deepEqual(input.vm.selectedProps, []);
  }
});

test('schema changes after partial success block retries without restoring successful records', async t => {
  let calls = 0;
  const input = await mountBatch(t, { method: async () => {
    calls++;
    return { failures: [{ key: 2, message: 'Try again' }] };
  } });
  await prepare(input);
  input.vm.handleSubmit();
  await flush();
  input.crud.propOption[0].rules = [{ required: true }];
  input.vm.handleSubmit();
  await flush();
  assert.equal(calls, 1);
  assert.equal(input.vm.previewReady, false);
  assert.deepEqual(input.vm.entries.map(entry => entry.key), [2]);
  assert.equal(await input.vm.handlePreview(), false);
  input.vm.handleFieldsChange(['name']);
  input.vm.handleSubmit();
  assert.equal(calls, 1);
  assert.deepEqual(input.vm.entries.map(entry => entry.key), [2]);
});

test('unchanged cloned configuration and unrelated dictionaries keep a valid preview', async t => {
  let calls = 0;
  const input = await mountBatch(t, { method: async () => { calls++; } });
  await prepare(input);
  input.crud.propOption = cloneModel(input.crud.propOption);
  input.crud.DIC.unrelated = [{ value: 'unrelated' }];
  await flush();
  assert.equal(input.vm.previewReady, true);
  input.vm.handleSubmit();
  await flush();
  assert.equal(calls, 1);
});

test('changing row identity blocks the current session and a new session takes a fresh snapshot', async t => {
  let calls = 0;
  const input = await mountBatch(t, { rows: [{ id: 1, uuid: 'A', name: 'Original' }], method: async () => { calls++; } });
  await prepare(input);
  input.crud.rowKey = 'uuid';
  input.vm.handleSubmit();
  await flush();
  assert.equal(calls, 0);
  assert.equal(await input.vm.handlePreview(), false);
  input.vm.handleClose();
  await flush();
  input.vm.handleShow();
  await prepare(input);
  assert.deepEqual(input.vm.entries.map(entry => entry.key), ['A']);
  input.vm.handleSubmit();
  await flush();
  assert.equal(calls, 1);
});

test('settings changed during submission stop old completion and unsafe retries', async t => {
  const future = deferred();
  let calls = 0;
  const input = await mountBatch(t, { method: () => { calls++; return future.promise; } });
  await prepare(input);
  input.vm.handleSubmit();
  input.crud.propOption[0].batchEdit = false;
  future.resolve();
  await flush();
  assert.equal(input.vm.busy, false);
  assert.equal(input.vm.box, true);
  assert.equal(input.vm.previewReady, false);
  assert.equal(await input.vm.handlePreview(), false);
  input.vm.handleSubmit();
  assert.equal(calls, 1);
  assert.equal(input.emitted.filter(event => event.name === 'batch-success').length, 0);
});

test('batch respects ancestor restrictions from the original CRUD column tree', async t => {
  const { mountCrud } = require('./helpers/crud-source.cjs');
  const original = await mountCrud({}, { option: { column: [
    { label: 'Restricted', readonly: true, children: [column('salary', { type: 'number' })] },
    { label: 'Excluded', batchEdit: false, children: [column('secret')] },
    column('name'),
  ] } });
  t.after(() => original.unmount());
  assert.ok(original.vm.propOption.some(field => field.prop === 'salary'), 'CRUD flattens the original tree');
  const input = await mountBatch(t, { columns: original.vm.propOption, columnTree: original.vm.columnOption });
  assert.deepEqual(input.vm.columns.map(field => field.prop), ['name']);
});

test('changing an ancestor restriction blocks a same-tick submission', async t => {
  let calls = 0;
  const input = await mountBatch(t, { columns: [column('name')], columnTree: [{ label: 'Group', children: [column('name')] }],
    method: async () => { calls++; } });
  await prepare(input);
  input.crud.tableOption.column[0].batchEdit = false;
  input.vm.handleSubmit();
  await flush();
  assert.equal(calls, 0);
  assert.equal(input.vm.previewReady, false);
  assert.deepEqual(input.vm.columns, []);
});

test('custom renderForm fields cannot fall back to an empty text patch', async t => {
  const input = await mountBatch(t, { columns: [column('settings', { renderForm: () => null }), column('name')] });
  assert.deepEqual(input.vm.columns.map(field => field.prop), ['name']);
});

test('the real patch Form keeps explicit clears even when global forms filter empty values', async t => {
  const input = await mountBatch(t, { realForm: true, globalFormOptions: { filterNull: true } });
  input.vm.handleFieldsChange(['name']);
  await flush();
  const editor = input.vm.$refs.patchEditor;
  editor.form.name = 'Edited';
  await flush();
  editor.form.name = '';
  await flush();
  assert.equal(await input.vm.handlePreview(), true);
  assert.equal(input.vm.preview[0].row.name, '');
  assert.equal(input.vm.preparedPatch.name, '');
  assert.deepEqual(input.errors, []);
});

test('batch validation limits row concurrency by default and stops starting canceled work', async () => {
  const future = deferred();
  let active = true;
  let calls = 0;
  const columns = [column('name', { rules: [{ asyncValidator: () => { calls++; return future.promise; } }] })];
  const entries = batch.snapshotBatchRows(Array.from({ length: 12 }, (_,id) => ({ id, name: 'Original' })));
  const pending = batch.previewBatchRows(entries, { name: 'Updated' }, ['name'], columns, columns, { isCurrent: () => active });
  const started = calls;
  active = false;
  future.resolve();
  await pending;
  assert.equal(started, 4);
  assert.equal(calls, 4);
});

test('configurable validation concurrency preserves original row and error order', async t => {
  const gates = Array.from({ length: 6 }, () => deferred());
  const started = [];
  let active = 0, peak = 0;
  const input = await mountBatch(t, { validationConcurrency: 2,
    rows: gates.map((_, id) => ({ id, name: 'Original' })),
    columns: [column('name', { rules: [{ asyncValidator(_rule, _value, _callback, row) {
      started.push(row.id); active++; peak = Math.max(peak, active);
      return gates[row.id].promise.finally(() => active--);
    } }] })],
  });
  input.vm.handleFieldsChange(['name']); input.vm.handlePatchChange({ name: 'Updated' });
  const pending = input.vm.handlePreview();
  const firstWave = [...started];
  gates[1].reject(new Error('Row 1 rejected'));
  await flush();
  const secondWave = [...started];
  for (const gate of gates) gate.resolve();
  assert.equal(await pending, false);
  assert.deepEqual(firstWave, [0, 1]);
  assert.deepEqual(secondWave, [0, 1, 2]);
  assert.equal(peak, 2);
  assert.deepEqual(input.vm.preview.map(row => row.key), [0, 1, 2, 3, 4, 5]);
  assert.equal(input.vm.preview[1].errors[0].message, 'Row 1 rejected');
  assert.deepEqual(input.vm.preview[0].errors, []);
});

test('closing and reopening validates the new batch without starting more old row requests', async t => {
  const oldGate = deferred(), newGate = deferred();
  const started = { Old: [], New: [] };
  const input = await mountBatch(t, { rows: Array.from({ length: 10 }, (_,id) => ({ id, name: 'Original' })),
    columns: [column('name', { rules: [{ asyncValidator(_rule, value, _callback, row) {
      started[value].push(row.id); return value === 'Old' ? oldGate.promise : newGate.promise;
    } }] })],
  });
  input.vm.handleFieldsChange(['name']); input.vm.handlePatchChange({ name: 'Old' });
  const old = input.vm.handlePreview();
  input.vm.handleClose(); await flush(); input.vm.handleShow();
  input.vm.handleFieldsChange(['name']); input.vm.handlePatchChange({ name: 'New' });
  const current = input.vm.handlePreview();
  oldGate.resolve(); await old;
  const oldCount = started.Old.length;
  newGate.resolve(); assert.equal(await current, true);
  assert.equal(oldCount, 4);
  assert.equal(started.New.length, 10);
  assert.ok(input.vm.preview.every(entry => entry.row.name === 'New'));
});

test('unmount stops queued row validation from starting', async t => {
  const future = deferred();
  let calls = 0;
  const input = await mountBatch(t, { rows: Array.from({ length: 10 }, (_,id) => ({ id, name: 'Original' })),
    columns: [column('name', { rules: [{ asyncValidator: () => { calls++; return future.promise; } }] })],
  });
  input.vm.handleFieldsChange(['name']); input.vm.handlePatchChange({ name: 'Updated' });
  const pending = input.vm.handlePreview(); await input.unmount(); future.resolve();
  assert.equal(await pending, false);
  assert.equal(calls, 4);
});

test('batch locale messages expose the same nonempty keys in all three languages', () => {
  const messages = source.load('src/locale/messages/crud-batch.ts').default;
  const keys = Object.keys(messages['zh-cn']).sort();
  for (const language of ['zh-cn', 'zh', 'en']) {
    assert.deepEqual(Object.keys(messages[language]).sort(), keys);
    assert.ok(Object.values(messages[language]).every(value => typeof value === 'string' && value.length > 0));
  }
});
