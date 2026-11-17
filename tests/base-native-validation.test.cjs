const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const { parse, compileTemplate } = require('@vue/compiler-sfc');
const { ElForm, ElFormItem, formItemContextKey, ID_INJECTION_KEY } = require('./helpers/element-plus-form.cjs');
const { createSourceLoader, repository } = require('./helpers/source-loader.cjs');
const { vue, renderer, node, flush } = require('./helpers/vue-renderer.cjs');

const renderers = new Map();
function renderSource(relative) {
  if (renderers.has(relative)) return renderers.get(relative);
  const filename = path.join(repository, relative);
  const { descriptor } = parse(fs.readFileSync(filename, 'utf8'));
  const template = compileTemplate({ source: descriptor.template.content, filename, id: `native-${path.basename(path.dirname(filename))}` });
  assert.deepEqual(template.errors, []);
  const code = ts.transpileModule(template.code, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  new Function('require', 'exports', code)(require, exports);
  renderers.set(relative, exports.render);
  return exports.render;
}

// Exercise the native control's emit-then-validate boundary without mounting its
// DOM surface. Form, FormItem, async-validator, Vue and the Avue SFC stay real.
function nativeControl(empty) {
  return {
    props: { modelValue: {}, validateEvent: { type: Boolean, default: true } },
    emits: ['update:modelValue', 'change', 'finish', 'blur', 'focus'],
    setup(props, { emit, expose }) {
      const item = vue.inject(formItemContextKey);
      const validate = trigger => { if (props.validateEvent) item.validate(trigger).catch(() => {}); };
      const update = value => { emit('update:modelValue', value); validate('change'); };
      const commit = value => { emit('update:modelValue', value); emit('change', value); validate('change'); };
      expose({
        commit,
        clear: () => commit(empty),
        type: update,
        change: value => emit('change', value),
        finish: value => emit('finish', value),
      });
      return () => vue.h('span');
    },
  };
}

function findControl(vnode, type) {
  if (!vnode) return null;
  if (vnode.type === type) return vnode.component;
  const nested = vnode.component && findControl(vnode.component.subTree, type);
  if (nested) return nested;
  for (const child of Array.isArray(vnode.children) ? vnode.children : []) {
    const found = findControl(child, type);
    if (found) return found;
  }
  return null;
}

async function mount(t, scenario, initial = scenario.empty) {
  const loader = createSourceLoader();
  const Component = loader.component(`packages/element-plus/${scenario.component}/index.vue`);
  Component.render = renderSource(`packages/element-plus/${scenario.component}/index.vue`);
  const Control = nativeControl(scenario.empty);
  const model = vue.reactive({ field: initial });
  const component = vue.ref();
  const item = vue.ref();
  const validations = [];
  const updates = [];
  const changes = [];
  const finishes = [];
  const errors = [];
  const Probe = {
    setup() {
      const context = vue.inject(formItemContextKey);
      vue.provide(formItemContextKey, new Proxy(context, {
        get(target, key) {
          return key === 'validate' ? (trigger, ...args) => {
            validations.push({ trigger, value: model.field });
            return context.validate(trigger, ...args);
          } : Reflect.get(target, key);
        },
      }));
      return () => vue.h(Component, {
        ...scenario.props,
        ref: component,
        modelValue: model.field,
        'onUpdate:modelValue': value => { updates.push(value); model.field = value; },
        onChange: event => changes.push(event.value),
        onFinish: event => finishes.push(event.value),
      });
    },
  };
  const rules = [
    { required: true, message: '必填字段', trigger: ['change', 'blur'] },
    { validator(_rule, value, callback) { callback(value === scenario.invalid ? new Error('该值不符合业务规则') : undefined); }, trigger: 'change' },
  ];
  const app = renderer.createApp({ render: () => vue.h(ElForm, { model, rules: { field: rules } },
    () => vue.h(ElFormItem, { prop: 'field', ref: item, showMessage: false }, () => vue.h(Probe))) });
  for (const name of scenario.controls) app.component(name, Control);
  app.provide(ID_INJECTION_KEY, { prefix: 1, current: 0 });
  Object.assign(app.config.globalProperties, loader('src/utils/util.ts'), loader('src/utils/validate.ts'));
  app.config.warnHandler = () => {};
  app.config.errorHandler = error => errors.push(error);
  app.mount(node('root'));
  t.after(() => app.unmount());
  await flush(16);
  assert.deepEqual(errors, []);
  updates.length = changes.length = finishes.length = validations.length = 0;
  return { model, item: item.value, native: findControl(component.value.$.subTree, Control).exposed, updates, changes, finishes, validations, errors };
}

const scenarios = [
  { label: '数字', component: 'input-number', controls: ['ElInputNumber'], props: { type: 'number', dataType: 'number' }, empty: undefined, valid: 0, invalid: -1 },
  { label: '日期', component: 'date', controls: ['ElDatePicker'], props: { type: 'date', dataType: 'string', valueFormat: 'YYYY-MM-DD' }, empty: null, valid: '2026-10-26', invalid: '2026-10-25' },
  { label: '时间', component: 'time', controls: ['elTimePicker'], props: { type: 'time', dataType: 'string', valueFormat: 'HH:mm:ss' }, empty: null, valid: '09:30:00', invalid: '08:00:00' },
];

for (const scenario of scenarios) {
  test(`${scenario.label}首次填写时即时原生校验读取最新值${scenario.component === 'input-number' ? '，数字 0 也能通过必填' : ''}`, async t => {
    const field = await mount(t, scenario);
    field.native.commit(scenario.valid);
    assert.equal(field.model.field, scenario.valid);
    assert.deepEqual(field.validations[0], { trigger: 'change', value: scenario.valid });
    await flush(20);
    assert.equal(field.item.validateState, 'success');
    assert.deepEqual(field.updates, [scenario.valid]);
    assert.deepEqual(field.changes, [scenario.valid]);
  });

  test(`${scenario.label}清空时即时校验读取空值，并保留必填错误`, async t => {
    const field = await mount(t, scenario, scenario.valid);
    field.native.clear();
    assert.equal(field.model.field, scenario.empty);
    await flush(20);
    assert.equal(field.item.validateState, 'error');
    assert.equal(field.item.validateMessage, '必填字段');
    assert.ok(field.validations.every(event => event.value === scenario.empty));
    assert.deepEqual(field.updates, [scenario.empty]);
    assert.deepEqual(field.changes, [scenario.empty]);
  });

  test(`${scenario.label}非空值不绕过自定义校验，改为合法值后可恢复`, async t => {
    const field = await mount(t, scenario);
    field.native.commit(scenario.invalid);
    await flush(20);
    assert.equal(field.model.field, scenario.invalid);
    assert.equal(field.item.validateState, 'error');
    assert.equal(field.item.validateMessage, '该值不符合业务规则');
    field.native.commit(scenario.valid);
    await flush(20);
    assert.equal(field.model.field, scenario.valid);
    assert.equal(field.item.validateState, 'success');
    assert.deepEqual(field.updates, [scenario.invalid, scenario.valid]);
    assert.deepEqual(field.changes, [scenario.invalid, scenario.valid]);
    assert.deepEqual(field.errors, []);
  });
}

test('OTP 每次输入只更新一次模型，业务 change 和 finish 保留原生事件语义', async t => {
  const field = await mount(t, {
    component: 'input-otp', controls: ['ElInputOtp'], props: { length: 4 }, empty: '', invalid: '0000',
  });
  for (const value of ['1', '12', '1234']) {
    field.native.type(value);
    assert.equal(field.model.field, value);
    await flush(12);
  }
  assert.deepEqual(field.updates, ['1', '12', '1234']);
  assert.deepEqual(field.changes, []);
  assert.deepEqual(field.finishes, []);
  field.native.change('1234');
  field.native.finish('1234');
  await flush(12);
  assert.deepEqual(field.updates, ['1', '12', '1234']);
  assert.deepEqual(field.changes, ['1234']);
  assert.deepEqual(field.finishes, ['1234']);
  assert.deepEqual(field.errors, []);
});
