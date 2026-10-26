const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const { parse, compileTemplate } = require('@vue/compiler-sfc');
const { ElForm, ElFormItem, formItemContextKey, ID_INJECTION_KEY } = require('./helpers/element-plus-form.cjs');
const { createSourceLoader, repository } = require('./helpers/source-loader.cjs');
const { vue, renderer, node, flush } = require('./helpers/vue-renderer.cjs');

const surfaces = [
  { name: '级联选择', file: 'cascader', native: 'ElCascader', type: 'cascader', immediate: true },
  { name: '标签输入', file: 'input-tag', native: 'ElInputTag', type: 'tag', immediate: false },
];

function compileComponent(loader, surface) {
  const relative = `packages/element-plus/${surface.file}/index.vue`;
  const filename = path.join(repository, relative);
  const { descriptor, errors } = parse(fs.readFileSync(filename, 'utf8'));
  assert.deepEqual(errors, []);
  const template = compileTemplate({ source: descriptor.template.content, filename, id: surface.file });
  assert.deepEqual(template.errors, []);
  const compiled = ts.transpileModule(template.code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  new Function('require', 'exports', compiled)(require, exports);
  const component = loader.component(relative);
  component.render = exports.render;
  return component;
}

async function mount(t, surface) {
  const loader = createSourceLoader();
  const Field = compileComponent(loader, surface);
  const model = vue.reactive({ value: [] });
  const form = vue.ref();
  const item = vue.ref();
  const errors = [];
  const updates = [];
  const changes = [];
  let commit;
  let clears = 0;
  const rules = [
    { type: 'array', required: true, message: '请选择内容', trigger: ['change', 'blur'] },
    { validator(_rule, value, callback) {
      callback(value.includes('blocked') ? new Error('不允许该值') : undefined);
    }, trigger: 'change' },
  ];
  // Retain each native control's validation timing. The source Avue template,
  // real Element Plus Form/FormItem and async-validator handle the model/rules.
  const NativeControl = {
    props: { modelValue: {}, validateEvent: { type: Boolean, default: true } },
    emits: ['update:modelValue', 'change'],
    setup(props, { emit }) {
      const context = vue.inject(formItemContextKey);
      const validate = () => {
        if (props.validateEvent) context.validate('change').catch(() => {});
      };
      if (!surface.immediate) vue.watch(() => props.modelValue, validate);
      commit = value => {
        emit('update:modelValue', value);
        emit('change', value);
        if (surface.immediate) validate();
      };
      return () => vue.h('span');
    },
  };
  const app = renderer.createApp({
    render: () => vue.h(ElForm, { model, ref: form }, () => vue.h(ElFormItem, {
      prop: 'value', rules, ref: item, showMessage: false,
    }, () => vue.h(Field, {
      prop: 'value', type: surface.type, rules, dataType: 'array',
      modelValue: model.value,
      clearValidate(prop) { clears++; form.value.clearValidate(prop); },
      'onUpdate:modelValue': value => { updates.push(value); model.value = value; },
      onChange: event => changes.push(event.value),
    }))),
  });
  app.component(surface.native, NativeControl);
  app.provide(ID_INJECTION_KEY, { prefix: 2, current: 0 });
  Object.assign(app.config.globalProperties, loader.load('src/utils/util.ts'), loader.load('src/utils/validate.ts'));
  app.config.warnHandler = () => {};
  app.config.errorHandler = error => errors.push(error);
  app.mount(node('root'));
  t.after(() => app.unmount());
  await flush(16);
  assert.equal(typeof commit, 'function');
  assert.deepEqual(errors, []);
  updates.length = changes.length = 0;
  return { model, item: item.value, commit, errors, updates, changes, get clears() { return clears; } };
}

async function settle() {
  await flush(16);
  // Let the former setTimeout(clearValidate) compensation run before checking.
  await new Promise(resolve => setTimeout(resolve, 0));
  await flush(8);
}

for (const surface of surfaces) {
  test(`${surface.name}非空但自定义规则失败时，错误不会被延迟清理覆盖`, async t => {
    const field = await mount(t, surface);
    field.commit(['blocked']);
    await settle();
    assert.deepEqual(field.model.value, ['blocked']);
    assert.equal(field.item.validateState, 'error');
    assert.equal(field.item.validateMessage, '不允许该值');
    assert.equal(field.clears, 0);
    assert.deepEqual(field.updates, [['blocked']]);
    assert.deepEqual(field.changes, [['blocked']]);
    assert.deepEqual(field.errors, []);
  });

  test(`${surface.name}合法值才通过校验，清空后仍保留必填错误`, async t => {
    const field = await mount(t, surface);
    field.commit(['blocked']);
    await settle();
    assert.equal(field.item.validateState, 'error');
    field.commit(['accepted']);
    await settle();
    assert.deepEqual(field.model.value, ['accepted']);
    assert.equal(field.item.validateState, 'success');
    field.commit([]);
    await settle();
    assert.deepEqual(field.model.value, []);
    assert.equal(field.item.validateState, 'error');
    assert.equal(field.item.validateMessage, '请选择内容');
    assert.equal(field.clears, 0);
    assert.deepEqual(field.errors, []);
  });
}
