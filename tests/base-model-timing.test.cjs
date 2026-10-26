const assert = require('node:assert/strict');
const test = require('node:test');
const { renderer, hostNode, flush, vue } = require('./helpers/vue-renderer.cjs');
const { createSourceLoader } = require('./helpers/source-loader.cjs');

const loader = createSourceLoader({ mocks: {
  'core/packages': { logs() {} },
  'common/components/icon/index': { render: () => null },
  'plugin/watermark/': { detailImg() {} },
  'plugin/qiniu/': { getToken() {} },
  'plugin/ali/': { getClient() {} },
} });
const props = loader('packages/core/common/props.ts').default;
const event = loader('packages/core/common/event.ts').default;
const { validatenull } = loader('src/utils/validate.ts');
const { cloneModel } = loader('src/core/model.ts');
const icon = loader.component('packages/element-plus/input-icon/index.vue');
const map = loader.component('packages/element-plus/input-map/index.vue');
const dynamic = loader.component('packages/element-plus/dynamic/index.vue');

async function mountInput(t, value, options = {}) {
  const model = vue.ref(cloneModel(value));
  const component = vue.ref();
  const updates = [];
  const changes = [];
  const rawUpdates = [];
  const rawChanges = [];
  const observed = [];
  const errors = [];
  const Input = {
    mixins: [props(), event()],
    data: () => options.data || {},
    methods: { validatenull, ...options.methods },
    render: () => null,
  };
  const app = renderer.createApp({
    render() {
      return vue.h(Input, {
        ...options.props,
        modelValue: model.value,
        ref: component,
        change: payload => {
          observed.push({ kind: 'callback', value: cloneModel(payload.value), model: cloneModel(model.value) });
          options.change?.(payload);
        },
        'onUpdate:modelValue': next => {
          updates.push(cloneModel(next));
          rawUpdates.push(next);
          model.value = cloneModel(next);
          options.update?.(next, component.value);
        },
        onChange: payload => {
          changes.push(cloneModel(payload.value));
          rawChanges.push(payload);
          observed.push({ kind: 'event', value: cloneModel(payload.value), model: cloneModel(model.value) });
        },
      });
    },
  });
  app.config.errorHandler = error => errors.push(String(error));
  app.mount(hostNode('root'));
  let closed = false;
  const close = () => { if (!closed) { closed = true; app.unmount(); } };
  t.after(close);
  await flush();
  assert.deepEqual(errors, []);
  const reset = () => {
    updates.length = changes.length = rawUpdates.length = rawChanges.length = observed.length = 0;
  };
  reset();
  return { vm: component.value, model, updates, changes, rawUpdates, rawChanges, observed, errors, reset, close };
}

test('基础组件替换值在原生控件同步校验前发布，业务 change 读取最新父模型', async t => {
  const input = await mountInput(t, '');
  input.vm.text = '#b51111ff';
  assert.equal(input.model.value, '#b51111ff');
  assert.deepEqual(input.updates, ['#b51111ff']);
  await flush();
  assert.deepEqual(input.observed, [
    { kind: 'callback', value: '#b51111ff', model: '#b51111ff' },
    { kind: 'event', value: '#b51111ff', model: '#b51111ff' },
  ]);
  assert.deepEqual(input.updates, ['#b51111ff'], 'Queued deep watcher must not repeat the same replacement');
  assert.deepEqual(input.changes, ['#b51111ff']);
  assert.deepEqual(input.errors, []);
});

test('上传拖拽的两次 splice 只发布最终数组，业务不会看到暂时缺少文件的中间值', async t => {
  let onEnd;
  const upload = createSourceLoader({ globals: { window: { Sortable: { create(_node, options) { onEnd = options.onEnd; } } } }, mocks: {
    'plugin/watermark/': { detailImg() {} },
    'plugin/qiniu/': { getToken() {} },
    'plugin/ali/': { getClient() {} },
  } }).component('packages/element-plus/upload/index.vue');
  const input = await mountInput(t, ['A', 'B', 'C'], { props: { type: 'upload' } });
  const context = {
    get text() { return input.vm.text; },
    $el: { querySelectorAll: () => [{}] },
    $nextTick: callback => Promise.resolve().then(callback),
    setSort() {},
  };
  upload.methods.setSort.call(context);
  onEnd({ oldIndex: 0, newIndex: 2 });
  await flush();
  assert.deepEqual(input.updates, [['B', 'C', 'A']]);
  assert.deepEqual(input.changes, [['B', 'C', 'A']]);
  assert.deepEqual(input.model.value, ['B', 'C', 'A']);
});

test('dynamic 补全行元信息的深层改动保持批处理，不在同步赋值栈重入 hook', async t => {
  let depth = 0;
  let maximumDepth = 0;
  let calls = 0;
  const input = await mountInput(t, [{ name: 'A' }], {
    props: { type: 'dynamic' },
    methods: {
      initData: dynamic.methods.initData,
      handleTextValue() {
        calls++;
        maximumDepth = Math.max(maximumDepth, ++depth);
        try { dynamic.methods.handleTextValue.call(this, this.text); }
        finally { depth--; }
      },
    },
  });
  calls = 0;
  maximumDepth = 0;
  input.vm.text = [{ name: 'C' }, { name: 'D' }];
  assert.equal(calls, 0, 'Replacement publication must not run deep mutation hooks synchronously');
  await flush();
  assert.equal(maximumDepth, 1);
  assert.ok(calls > 0);
  assert.deepEqual(input.model.value.map(row => [row.name, row.$cellEdit, row.$index]), [
    ['C', true, 0], ['D', true, 1],
  ]);
  assert.deepEqual(input.errors, []);
});

test('引用替换后同一 tick 的深改不会被同步发布快照吞掉', async t => {
  const input = await mountInput(t, { nested: { value: 0 } });
  input.vm.text = { nested: { value: 1 } };
  assert.deepEqual(input.model.value, { nested: { value: 1 } });
  input.vm.text.nested.value = 2;
  await flush();
  assert.deepEqual(input.model.value, { nested: { value: 2 } });
  assert.deepEqual(input.updates, [{ nested: { value: 1 } }, { nested: { value: 2 } }]);
  assert.deepEqual(input.changes, [{ nested: { value: 2 } }], 'A queued stale business notification must not follow the latest model');
});

test('同步模型回显保护仍允许稍后外部恢复先前值，也允许同一 tick 的新外部值覆盖本地编辑', async t => {
  const input = await mountInput(t, { nested: { value: 0 } });
  input.vm.text = { nested: { value: 1 } };
  input.vm.text.nested.value = 2;
  await flush();
  assert.equal(input.model.value.nested.value, 2);
  input.model.value = { nested: { value: 1 } };
  await flush();
  assert.equal(input.vm.text.nested.value, 1);
  assert.equal(input.model.value.nested.value, 1);
  input.vm.text = { nested: { value: 2 } };
  input.vm.text.nested.value = 3;
  input.model.value = { nested: { value: 4 } };
  await flush();
  assert.equal(input.vm.text.nested.value, 4);
  assert.equal(input.model.value.nested.value, 4);
  assert.deepEqual(input.errors, []);
});

test('同步模型监听器重入修改组件时仅通知最终业务值，不发送已过期的 change', async t => {
  const input = await mountInput(t, '', {
    update(value, instance) { if (value === 'first') instance.text = 'second'; },
  });
  input.vm.text = 'first';
  assert.equal(input.model.value, 'second');
  await flush();
  assert.deepEqual(input.updates, ['first', 'second']);
  assert.deepEqual(input.changes, ['second']);
  assert.ok(input.observed.every(entry => entry.value === 'second' && entry.model === 'second'));
  assert.deepEqual(input.errors, []);
});

test('模型、change 参数与去重快照彼此隔离，业务修改已发出参数不会污染当前值', async t => {
  const input = await mountInput(t, { nested: { value: 0 } });
  input.vm.text = { nested: { value: 1 } };
  await flush();
  input.rawUpdates.at(-1).nested.value = 99;
  input.rawChanges.at(-1).value.nested.value = 88;
  assert.deepEqual(input.vm.text, { nested: { value: 1 } });
  assert.deepEqual(input.model.value, { nested: { value: 1 } });
  input.vm.handleChange(input.vm.text);
  await flush();
  assert.equal(input.updates.length, 1);
  assert.equal(input.changes.length, 1);
});

test('图标选择赋值后手动调用 handleChange 不会重复发布模型或业务事件', async t => {
  const input = await mountInput(t, '', { data: { box: true } });
  icon.methods.handleSubmit.call(input.vm, 'el-icon-user');
  assert.equal(input.model.value, 'el-icon-user');
  await flush();
  assert.deepEqual(input.updates, ['el-icon-user']);
  assert.deepEqual(input.changes, ['el-icon-user']);
  assert.equal(input.vm.box, false);
});

test('地图确认坐标的显式 handleChange 与公共 watcher 合并为一次发布', async t => {
  const input = await mountInput(t, [], {
    props: { type: 'map' },
    data: { poi: { longitude: 120, latitude: 30, formattedAddress: '杭州' } },
  });
  map.methods.setVal.call(input.vm);
  assert.deepEqual(input.model.value, [120, 30, '杭州']);
  await flush();
  assert.deepEqual(input.updates, [[120, 30, '杭州']]);
  assert.deepEqual(input.changes, [[120, 30, '杭州']]);
});

test('组件卸载后不发送尚未执行的业务 change 通知', async t => {
  const input = await mountInput(t, '');
  input.vm.text = 'latest';
  assert.deepEqual(input.updates, ['latest']);
  input.close();
  await flush();
  assert.deepEqual(input.changes, []);
});

test('完整 Form 在字段 change 前同步 bind 并清空级联，回调闭包读取最新外层 v-model', async t => {
  const { createLoader } = require('./helpers/form-source.cjs');
  const formLoader = createLoader();
  const Form = formLoader.component('packages/element-plus/form/index.vue');
  const Temp = loader.component('packages/core/components/form/index.vue');
  const column = { label: '颜色', prop: 'color', type: 'color', bind: 'theme.color', cascader: ['dependent'] };
  const config = { filterDic: true, column: [column, { prop: 'dependent' }] };
  const model = vue.ref({ color: '', theme: { color: '' }, dependent: 'old dependency' });
  const input = vue.ref();
  const form = vue.ref();
  const observed = [];
  const errors = [];
  const Base = { mixins: [props(), event()], methods: { validatenull }, render: () => null };
  Temp.render = function () {
    return vue.h(Base, {
      ref: input,
      modelValue: this.text,
      'onUpdate:modelValue': value => { this.text = value; },
      change: () => observed.push(cloneModel(model.value)),
    });
  };
  const FormShell = {
    methods: { clearValidate() {}, validate(callback) { callback(true, {}); } },
    render() { return vue.h('form', this.$slots.default?.()); },
  };
  Form.render = function () {
    return vue.h(FormShell, { ref: 'form' }, {
      default: () => this.formCreate ? vue.h(Temp, {
        column,
        modelValue: this.form.color,
        'onUpdate:modelValue': value => this.setFieldValue(column, value),
        onChange: value => this.propChange(value, column),
      }) : null,
    });
  };
  const app = renderer.createApp({
    render: () => vue.h(Form, {
      ref: form,
      option: config,
      modelValue: model.value,
      'onUpdate:modelValue': value => { model.value = cloneModel(value); },
    }),
  });
  Object.assign(app.config.globalProperties,
    formLoader('src/utils/util.ts'), formLoader('src/utils/validate.ts'), {
      $AVUE: { optionValidate: false, formOption: {} },
      $axios: () => Promise.resolve({ data: [] }),
    });
  app.config.errorHandler = error => errors.push(String(error));
  app.mount(hostNode('root'));
  t.after(() => app.unmount());
  await flush();
  observed.length = 0;
  input.value.text = '#409eff';
  assert.equal(form.value.form.color, '#409eff', 'Native validation must see the new field immediately');
  await flush();
  assert.equal(observed.length, 1);
  assert.equal(observed[0].color, '#409eff');
  assert.equal(observed[0].theme.color, '#409eff');
  assert.equal(observed[0].dependent, '');
  assert.deepEqual(errors, []);
});
