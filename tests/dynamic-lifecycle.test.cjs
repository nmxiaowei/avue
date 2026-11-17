const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { parse, compileTemplate } = require('@vue/compiler-sfc');
const { createSourceLoader, uiComponentMock } = require('./helpers/source-loader.cjs');
const { renderer, hostNode, vue, flush } = require('./helpers/vue-renderer.cjs');

async function mountDynamic(t, rows = [{ name: 'A' }, { name: 'B' }, { name: 'C' }], nested = false) {
  const loader = createSourceLoader({ resolveMock: uiComponentMock });
  const Dynamic = loader.component('packages/element-plus/dynamic/index.vue');
  const { cloneModel } = loader.load('src/core/model.ts');
  Dynamic.render = () => null;
  if (nested) {
    const filename = path.resolve(__dirname, '../packages/element-plus/dynamic/index.vue');
    const { descriptor } = parse(fs.readFileSync(filename, 'utf8'));
    const template = compileTemplate({ source: descriptor.template.content, filename, id: 'dynamic-nested-test' });
    assert.deepEqual(template.errors, []);
    const compiled = ts.transpileModule(template.code, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const output = {};
    new Function('require', 'exports', compiled)(require, output);
    Dynamic.render = output.render;
  }
  const model = vue.ref(rows), instance = vue.ref(), mode = vue.ref('edit');
  const calls = [], updates = [], errors = [];
  const children = { type: 'form', column: [{ prop: 'name' }], rowDel(row, done) { calls.push({ row, done }); } };
  const app = renderer.createApp({ render: () => vue.h(Dynamic, {
    ref: instance, type: 'dynamic', children, boxType: mode.value, modelValue: model.value,
    'onUpdate:modelValue': value => { updates.push(cloneModel(value)); model.value = cloneModel(value); },
  }) });
  Object.assign(app.config.globalProperties, loader.load('src/utils/util.ts'), loader.load('src/utils/validate.ts'));
  if (nested) {
    const Form = loader.component('packages/element-plus/form/index.vue');
    Form.render = function () { return vue.h('form'); };
    app.component('AvueForm', Form);
    app.component('ElButton', { render: () => null });
    Object.assign(app.config.globalProperties, { $AVUE: { optionValidate: false, formOption: {} }, $uploadFun: () => ({}) });
  }
  app.config.warnHandler = () => {};
  app.config.errorHandler = error => errors.push(error);
  app.mount(hostNode('root'));
  let mounted = true;
  const unmount = () => { if (mounted) { mounted = false; app.unmount(); } };
  t.after(unmount);
  await flush();
  assert.deepEqual(errors, []);
  return { vm: instance.value, model, mode, calls, updates, errors, unmount };
}

test('delayed deletions keep their row identity after another row is removed and parent clones the model', async t => {
  const input = await mountDynamic(t);
  input.vm.delRow(0); input.vm.delRow(1);
  input.calls[0].done(); await flush();
  input.calls[1].done(); await flush();
  assert.deepEqual(input.model.value.map(row => row.name), ['C']);
  assert.deepEqual(input.errors, []);
  assert.deepEqual(Object.keys(input.model.value[0]).sort(), ['$cellEdit', '$index', 'name']);
});

test('real nested Form model replacements preserve concurrent delete confirmations after reload', async t => {
  const input = await mountDynamic(t, undefined, true);
  input.vm.delRow(0); input.vm.delRow(1);
  const originalB = input.vm.text[1];
  input.calls[0].done(); await flush();
  assert.notEqual(input.vm.text[0], originalB, 'the remounted Form publishes a fresh row object');
  input.calls[1].done(); await flush();
  assert.deepEqual(input.model.value.map(row => row.name), ['C']);
  assert.deepEqual(input.errors, []);
  assert.deepEqual(Object.getOwnPropertySymbols(input.model.value[0]), []);
});

test('nested Form synchronous updates retain the latest value and external replacement invalidates deletion', async t => {
  const input = await mountDynamic(t, [{ id: 0, name: 'A' }], true);
  const child = input.vm.$refs.main[0];
  child.$emit('update:modelValue', { ...input.vm.text[0], name: 'B' });
  child.$emit('update:modelValue', { ...input.vm.text[0], name: 'C' });
  await flush();
  assert.equal(input.model.value[0].name, 'C');
  input.vm.delRow(0);
  input.model.value = [{ id: 0, name: 'Replacement' }];
  input.calls[0].done(); await flush();
  assert.deepEqual(input.model.value.map(row => row.name), ['Replacement']);
  assert.deepEqual(input.errors, []);
});

test('a completion callback can only delete its row once', async t => {
  const input = await mountDynamic(t);
  input.vm.delRow(0);
  input.calls[0].done(); await flush();
  input.calls[0].done(); await flush();
  assert.deepEqual(input.model.value.map(row => row.name), ['B', 'C']);
});

test('repeated confirmations for the same row cannot delete its successor', async t => {
  const input = await mountDynamic(t);
  input.vm.delRow(0); input.vm.delRow(0);
  input.calls[0].done(); input.calls[1].done(); await flush();
  assert.deepEqual(input.model.value.map(row => row.name), ['B', 'C']);
});

test('same-tick external replacement and reordering invalidate old delete targets', async t => {
  for (const replacement of [[{ name: 'X' }, { name: 'Y' }], [{ name: 'C' }, { name: 'B' }, { name: 'A' }]]) {
    const input = await mountDynamic(t);
    input.vm.delRow(0);
    input.model.value = replacement;
    input.calls[0].done(); await flush();
    assert.deepEqual(input.model.value.map(row => row.name), replacement.map(row => row.name));
  }
});

test('a replacement with the same business key is not the old deletion target', async t => {
  const input = await mountDynamic(t, [{ id: 0, name: 'Old' }]);
  input.vm.delRow(0);
  input.model.value = [{ id: 0, name: 'New' }]; await flush();
  input.calls[0].done(); await flush();
  assert.equal(input.model.value[0].name, 'New');
});

test('mode changes and unmounting invalidate outstanding delete callbacks', async t => {
  const input = await mountDynamic(t);
  input.vm.delRow(0);
  input.mode.value = 'add'; await flush();
  input.calls[0].done(); await flush();
  assert.equal(input.model.value.length, 3);
  input.vm.delRow(1);
  input.unmount();
  const count = input.updates.length;
  input.calls[1].done(); await flush();
  assert.equal(input.updates.length, count);
});
