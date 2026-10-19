const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { parse, compileTemplate } = require('@vue/compiler-sfc');
const { createSourceLoader, uiComponentMock } = require('./helpers/source-loader.cjs');
const { vue, flush, deferred } = require('./helpers/vue-renderer.cjs');

const filename = path.resolve(__dirname, '../packages/element-plus/form/index.vue');
const { descriptor } = parse(fs.readFileSync(filename, 'utf8'));
const template = compileTemplate({ source: descriptor.template.content, filename, id: 'form-dynamic-test' });
assert.deepEqual(template.errors, []);
const compiled = ts.transpileModule(template.code, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const renderModule = {};
new Function('require', 'exports', compiled)(require, renderModule);
const node = type => ({ type, children: [], parent: null, style: {} });
const renderer = vue.createRenderer({
  createElement: node, createText: node, createComment: node,
  setText: (target, text) => { target.text = text; },
  setElementText: (target, text) => { target.text = text; target.children = []; },
  parentNode: target => target.parent, nextSibling: () => null,
  insert(target, parent, anchor) {
    if (target.parent) target.parent.children.splice(target.parent.children.indexOf(target), 1);
    target.parent = parent;
    const index = anchor ? parent.children.indexOf(anchor) : -1;
    parent.children.splice(index < 0 ? parent.children.length : index, 0, target);
  },
  remove(target) { if (target.parent) target.parent.children.splice(target.parent.children.indexOf(target), 1); },
  patchProp: (target, key, _before, value) => { target[key] = value; },
});

async function mount(t, { option = {}, validators = {}, parentErrors = {} } = {}) {
  const calls = [], errors = [], submits = [];
  const Cell = {
    props: ['prop', 'index'],
    methods: { validateCellForm() { calls.push([this.prop, this.index]); return validators[this.prop][this.index](); } },
    render: () => null,
  };
  const Dynamic = { props: ['column'], render() {
    const cells = validators[this.column.prop] || [];
    return vue.h('div', cells.map((_, index) => vue.h(Cell, {
      key: index, ref: 'main', ref_for: this.column.children.type === 'form', prop: this.column.prop, index,
    })));
  } };
  const Wrapper = { props: ['column'], render() { return vue.h(Dynamic, { ref: 'temp', column: this.column }); } };
  const loader = createSourceLoader({ resolveMock(request, from) {
    if (request === 'common/components/form/index') return { __esModule: true, default: Wrapper };
    return uiComponentMock(request, from);
  } });
  const Form = loader.component('packages/element-plus/form/index.vue');
  Form.render = renderModule.render;
  const instance = vue.ref();
  const app = renderer.createApp({ render: () => vue.h(Form, { ref: instance, modelValue: {},
    option: { column: [], menuBtn: false, ...option }, onSubmit: value => submits.push(value) }) });
  const surface = { render() { return vue.h('div', {}, this.$slots.default?.()); } };
  app.component('ElForm', { methods: { validate(callback) { callback(!Object.keys(parentErrors).length, parentErrors); }, clearValidate() {} }, render: surface.render });
  for (const name of ['ElRow', 'ElCol', 'AvueGroup', 'ElTabs', 'ElTabPane', 'ElFormItem', 'ElTooltip']) app.component(name, surface);
  Object.assign(app.config.globalProperties, loader.load('src/utils/util.ts'), loader.load('src/utils/validate.ts'), {
    $AVUE: { optionValidate: false, formOption: {} }, $axios: () => Promise.resolve({ data: [] }), $uploadFun: () => ({}),
  });
  app.config.warnHandler = () => {};
  app.config.errorHandler = error => errors.push(error);
  app.mount(node('root'));
  let mounted = true;
  const unmount = () => { if (mounted) { mounted = false; app.unmount(); } };
  t.after(unmount);
  await flush();
  assert.deepEqual(errors, []);
  return { vm: instance.value, calls, errors, submits, unmount };
}
const dynamic = (prop, type = 'form') => ({ prop, type: 'dynamic', children: { type, column: [{ prop: 'name' }] } });
const issue = message => ({ name: [{ field: 'name', message }] });
async function validate(input) {
  let result;
  input.vm.validate((valid, hide, errors) => { result = { valid, errors }; });
  await flush();
  return result;
}

test('tabsVerifyAll false skips unmounted dynamic fields in inactive tabs', async t => {
  const input = await mount(t, { option: { tabs: true, tabsVerifyAll: false, tabsActive: 1,
    group: [{ label: 'Active', column: [] }, { label: 'Other', column: [dynamic('items')] }] },
  validators: { items: [() => Promise.resolve(issue('inactive'))] } });
  assert.equal(input.vm.$refs.items, undefined);
  const result = await validate(input);
  assert.equal(result.valid, true);
  assert.deepEqual(input.calls, []);
});

test('tabsVerifyAll true still validates nonvisible dynamic fields', async t => {
  const input = await mount(t, { option: { tabs: true, tabsVerifyAll: true, tabsActive: 1,
    group: [{ label: 'Active', column: [] }, { label: 'Other', column: [dynamic('items')] }] },
  validators: { items: [() => Promise.resolve(issue('inactive but required'))] } });
  const result = await validate(input);
  assert.equal(result.valid, false);
  assert.deepEqual(input.calls, [['items', 0]]);
});

test('each form row keeps its own error path and cannot overwrite another dynamic field', async t => {
  const input = await mount(t, { option: { column: [dynamic('items'), dynamic('other')] },
    validators: { items: [() => Promise.resolve(issue('first')), () => Promise.resolve(issue('second'))],
      other: [() => Promise.resolve(issue('other'))] } });
  const result = await validate(input);
  assert.equal(result.valid, false);
  assert.deepEqual(Object.keys(result.errors).sort(), ['items', 'other']);
  assert.equal(result.errors.items['0.name'][0].message, 'first');
  assert.equal(result.errors.items['1.name'][0].message, 'second');
  assert.equal(result.errors.other['0.name'][0].message, 'other');
  assert.equal(result.errors.items['1.name'][0].rowIndex, 1);
  assert.equal(result.errors.items['1.name'][0].field, 'items.1.name');
});

test('empty form dynamics and CRUD dynamics keep their existing validation behavior', async t => {
  const error = { 'list.0.name': [{ message: 'required' }] };
  const input = await mount(t, { option: { column: [dynamic('empty'), dynamic('table', 'crud')] },
    validators: { empty: [], table: [() => Promise.resolve(error)] } });
  const result = await validate(input);
  assert.equal(result.valid, false);
  assert.deepEqual(result.errors.table, error);
});

test('synchronous child validator exceptions become a row-specific validation failure', async t => {
  const input = await mount(t, { option: { column: [dynamic('items')] },
    validators: { items: [() => { throw new Error('validator unavailable'); }] } });
  const result = await validate(input);
  assert.equal(result.valid, false);
  assert.match(JSON.stringify(result.errors.items), /validator unavailable/);
  assert.equal(input.vm.allDisabled, false);
});

test('rejected child validation settles as failure without an unhandled rejection', async t => {
  const input = await mount(t, { option: { column: [dynamic('items')] },
    validators: { items: [() => Promise.reject(new Error('validation service failed'))] } });
  const result = await validate(input);
  assert.equal(result.valid, false);
  assert.equal(result.errors.items['0._error'][0].message, 'validation service failed');
  assert.equal(result.errors.items['0._error'][0].rowIndex, 0);
  assert.deepEqual(input.errors, []);
});

test('a parent array rule and child row errors are both retained', async t => {
  const parentErrors = { items: [{ field: 'items', message: 'Too many rows' }] };
  const input = await mount(t, { parentErrors, option: { column: [dynamic('items')] },
    validators: { items: [() => Promise.resolve(issue('Row is invalid'))] } });
  const result = await validate(input);
  assert.equal(result.valid, false);
  assert.deepEqual(result.errors.items._self, parentErrors.items);
  assert.equal(result.errors.items['0.name'][0].message, 'Row is invalid');
});

test('switching tabs while a child validator is pending ignores the old completion', async t => {
  const future = deferred();
  const input = await mount(t, { option: { tabs: true, tabsVerifyAll: false, tabsActive: 1,
    group: [{ label: 'First', column: [dynamic('items')] }, { label: 'Second', column: [] }] },
  validators: { items: [() => future.promise] } });
  let completed = false;
  input.vm.validate(() => { completed = true; }); await flush();
  input.vm.activeName = '2'; await flush();
  future.resolve({}); await flush();
  assert.equal(completed, false);
  assert.equal(input.vm.allDisabled, false);
});

test('unmounting while child validation is pending ignores its completion', async t => {
  const future = deferred();
  const input = await mount(t, { option: { column: [dynamic('items')] }, validators: { items: [() => future.promise] } });
  let completed = false;
  input.vm.validate(() => { completed = true; }); await flush();
  input.unmount(); future.resolve({}); await flush();
  assert.equal(completed, false);
});
