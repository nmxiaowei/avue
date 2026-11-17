const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const { parse, compileTemplate } = require('@vue/compiler-sfc');
const { ElForm, ElFormItem, formItemContextKey, ID_INJECTION_KEY } = require('./helpers/element-plus-form.cjs');
const { createSourceLoader, repository } = require('./helpers/source-loader.cjs');
const { vue, renderer, node, flush } = require('./helpers/vue-renderer.cjs');

const filename = path.join(repository, 'packages/element-plus/input-color/index.vue');
const { descriptor } = parse(fs.readFileSync(filename, 'utf8'));
const template = compileTemplate({ source: descriptor.template.content, filename, id: 'color-validation-test' });
assert.deepEqual(template.errors, []);
const compiled = ts.transpileModule(template.code, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const templateExports = {};
new Function('require', 'exports', compiled)(require, templateExports);

// Keep the Element Plus controls' validation ordering, but omit their DOM-only
// popper/input surfaces. The Form, FormItem, async-validator and Vue scheduler
// are the real installed implementations; the Avue script/template are compiled.
const Picker = {
  props: { modelValue: {}, validateEvent: { type: Boolean, default: true } },
  emits: ['update:modelValue', 'change', 'blur', 'focus'],
  setup(props, { emit, expose }) {
    const item = vue.inject(formItemContextKey);
    const commit = value => {
      emit('update:modelValue', value);
      emit('change', value);
      if (props.validateEvent) item.validate('change').catch(() => {});
    };
    expose({ confirm: commit, clear: () => commit(null) });
    return () => vue.h('span');
  },
};
const Input = {
  props: { modelValue: {}, validateEvent: { type: Boolean, default: true } },
  emits: ['update:modelValue', 'change', 'blur'],
  setup(props, { emit, expose, slots }) {
    const item = vue.inject(formItemContextKey);
    vue.watch(() => props.modelValue, () => {
      if (props.validateEvent) item.validate('change').catch(() => {});
    });
    expose({
      type(value) { emit('update:modelValue', value); },
      clear() { emit('update:modelValue', ''); emit('change', ''); },
      blur() { emit('blur', {}); if (props.validateEvent) item.validate('blur').catch(() => {}); },
    });
    return () => vue.h('div', slots.append?.());
  },
};

async function mount(t, value = '') {
  const loader = createSourceLoader();
  const Color = loader.component('packages/element-plus/input-color/index.vue');
  Color.render = templateExports.render;
  const model = vue.reactive({ color: value });
  const component = vue.ref();
  const item = vue.ref();
  const validations = [];
  const changes = [];
  const updates = [];
  const errors = [];
  const validationProbe = {
    setup() {
      const context = vue.inject(formItemContextKey);
      const validate = (trigger, ...args) => {
        validations.push({ trigger, value: model.color });
        return context.validate(trigger, ...args);
      };
      vue.provide(formItemContextKey, new Proxy(context, {
        get(target, key) { return key === 'validate' ? validate : Reflect.get(target, key); },
      }));
      return () => vue.h(Color, {
        ref: component, modelValue: model.color, dataType: 'string', colorFormat: 'hex',
        onChange: event => changes.push(event.value),
        'onUpdate:modelValue': next => { updates.push(next); model.color = next; },
      });
    },
  };
  const app = renderer.createApp({ render: () => vue.h(ElForm, {
    model, rules: { color: [{ required: true, message: '请选择颜色', trigger: ['change', 'blur'] }] },
  }, () => vue.h(ElFormItem, { prop: 'color', ref: item, showMessage: false }, () => vue.h(validationProbe))) });
  app.component('ElInput', Input);
  app.component('ElColorPicker', Picker);
  app.provide(ID_INJECTION_KEY, { prefix: 1, current: 0 });
  Object.assign(app.config.globalProperties, loader.load('src/utils/util.ts'), loader.load('src/utils/validate.ts'));
  app.config.warnHandler = () => {};
  app.config.errorHandler = error => errors.push(error);
  app.mount(node('root'));
  t.after(() => app.unmount());
  await flush(16);
  assert.deepEqual(errors, []);
  changes.length = 0;
  updates.length = 0;
  validations.length = 0;
  const findControl = (vnode, type) => {
    if (!vnode) return null;
    if (vnode.type === type) return vnode.component;
    const nested = vnode.component && findControl(vnode.component.subTree, type);
    if (nested) return nested;
    for (const child of Array.isArray(vnode.children) ? vnode.children : []) {
      const found = findControl(child, type);
      if (found) return found;
    }
    return null;
  };
  const input = findControl(component.value.$.subTree, Input).exposed;
  const picker = findControl(component.value.$.subTree, Picker).exposed;
  return { model, component: component.value, item: item.value, input, picker, validations, changes, updates, errors };
}

test('首次确认颜色时，必填校验读取更新后的外层表单值并立即通过', async t => {
  const field = await mount(t);
  field.picker.confirm('#b51111ff');
  await flush(20);
  assert.equal(field.model.color, '#b51111ff');
  assert.deepEqual(field.validations[0], { trigger: 'change', value: '#b51111ff' });
  assert.equal(field.item.validateState, 'success');
  assert.deepEqual(field.changes, ['#b51111ff']);
  assert.deepEqual(field.updates, ['#b51111ff']);
});

test('已有必填错误后首次选择颜色会清除错误，不保留旧值校验结果', async t => {
  const field = await mount(t);
  await field.item.validate('change').catch(() => {});
  assert.equal(field.item.validateState, 'error');
  field.picker.confirm('#b51111ff');
  await flush(20);
  assert.ok(field.validations.every(event => event.value === '#b51111ff'));
  assert.equal(field.item.validateState, 'success');
});

test('手动输入颜色和失焦仍能同步模型并执行既有 change/blur 校验', async t => {
  const field = await mount(t);
  field.input.type('#123456');
  await flush(20);
  field.input.blur();
  await flush(12);
  assert.equal(field.model.color, '#123456');
  assert.equal(field.item.validateState, 'success');
  assert.deepEqual(field.changes, ['#123456']);
  assert.deepEqual(field.updates, ['#123456']);
  assert.ok(field.validations.some(event => event.trigger === 'change' && event.value === '#123456'));
  assert.ok(field.validations.some(event => event.trigger === 'blur' && event.value === '#123456'));
});

test('清空颜色面板或输入框后，必填校验读取清空后的模型并显示错误', async t => {
  for (const surface of ['picker', 'input']) {
    const field = await mount(t, '#123456');
    field[surface].clear();
    await flush(20);
    assert.ok(field.model.color === '' || field.model.color === null);
    assert.equal(field.item.validateState, 'error');
    assert.ok(field.validations.every(event => event.value === '' || event.value === null));
    assert.equal(field.changes.length, 1);
    assert.equal(field.updates.length, 1);
  }
});

test('父表单程序回填及相同颜色回写不会产生循环或重复 change/update 事件', async t => {
  const field = await mount(t);
  field.model.color = '#336699';
  await flush(20);
  assert.equal(field.component.text, '#336699');
  assert.deepEqual(field.changes, ['#336699']);
  assert.deepEqual(field.updates, ['#336699']);
  field.model.color = '#336699';
  await flush(12);
  assert.deepEqual(field.changes, ['#336699']);
  assert.deepEqual(field.updates, ['#336699']);
  assert.deepEqual(field.errors, []);
});
