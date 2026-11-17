const assert = require('node:assert/strict');
const test = require('node:test');
const { h, ref } = require('vue');
const { renderer, flush } = require('./helpers/vue-renderer.cjs');
const { loadSource, createSourceLoader } = require('./helpers/input-source.cjs');

const props = loadSource('packages/core/common/props.ts').default;
const event = loadSource('packages/core/common/event.ts').default;
const { cloneModel } = loadSource('src/core/model.ts');
const { validatenull } = loadSource('src/utils/validate.ts');
const { initVal } = loadSource('src/core/dataformat.ts');
const { detail } = loadSource('src/core/detail.ts');
const select = createSourceLoader({
  'core/packages': { logs() {} },
  'core/dic': { sendDic() { throw new Error('Unexpected dictionary request'); } },
})('packages/element-plus/select/index.vue').default;

async function mountInput(t, initial, options = {}) {
  const model = ref(cloneModel(initial));
  const component = ref();
  const errors = [];
  const updates = [];
  const changes = [];
  const hookCalls = { text: 0, model: 0 };
  const Input = {
    mixins: [props(), event()],
    methods: {
      validatenull,
      handleTextValue() { hookCalls.text++; },
      handleModelValue() { hookCalls.model++; },
    },
    render() { return null; },
  };
  const app = renderer.createApp({
    render() {
      return h(Input, {
        ...options,
        ref: component,
        modelValue: model.value,
        'onUpdate:modelValue': value => {
          updates.push(cloneModel(value));
          if (updates.length > 12) throw new Error('Repeated model echo');
          model.value = cloneModel(value);
        },
        onChange: value => changes.push(cloneModel(value.value)),
      });
    },
  });
  app.config.errorHandler = error => errors.push(String(error));
  app.mount({ children: [] });
  t.after(() => app.unmount());
  await flush();
  assert.deepEqual(errors, []);
  return { model, component: component.value, errors, updates, changes, hookCalls };
}

const scenarios = [
  ['string', 'old', {}, input => { input.text = 'new'; }, 'new'],
  ['number', 1, { dataType: 'number' }, input => { input.text = 2; }, 2],
  ['boolean', false, {}, input => { input.text = true; }, true],
  ['array deep edit', [1, 2], { type: 'checkbox' }, input => { input.text.push(3); }, [1, 2, 3]],
  ['nested object', { nested: { value: 1 } }, {}, input => { input.text.nested.value = 2; }, { nested: { value: 2 } }],
  ['dynamic rows', [{ name: 'A' }], { type: 'dynamic' }, input => { input.text[0].name = 'B'; }, [{ name: 'B' }]],
  ['string multiple mode', '1,2', { type: 'select', multiple: true, dataType: 'number' }, input => { input.text.push(3); }, '1,2,3'],
  ['JSON multiple mode', '[1,2]', { type: 'select', multiple: true, dataType: 'json' }, input => { input.text.push(3); }, '[1,2,3]'],
  ['change payload isolation', { nested: { value: 1 } }, { change: params => { params.value.nested.value = 999; } }, input => { input.text.nested.value = 2; }, { nested: { value: 2 } }],
  ['parent deep edit', [{ name: 'A' }], { type: 'dynamic' }, (_input, model) => { model.value[0].name = 'C'; }, [{ name: 'C' }]],
  ['Date', new Date('2026-10-11T00:00:00Z'), {}, input => { input.text = new Date('2026-10-12T00:00:00Z'); }, new Date('2026-10-12T00:00:00Z')],
];

for (const [name, initial, options, edit, expected] of scenarios) {
  test(`input model: ${name} remains stable when the parent clones every update`, async t => {
    const input = await mountInput(t, initial, options);
    const settled = input.updates.length;
    input.model.value = cloneModel(input.model.value);
    await flush();
    assert.equal(input.updates.length, settled, 'An equal parent echo must not emit another update');
    edit(input.component, input.model);
    await flush();
    assert.deepEqual(input.model.value, expected);
    assert.deepEqual(input.errors, []);
    assert.equal(input.changes.length, input.updates.length, 'Preserve both event contracts');
    assert.equal(input.hookCalls.text, input.updates.length, 'Preserve handleTextValue calls');
    assert.ok(input.hookCalls.model > 0, 'Preserve handleModelValue calls');
  });
}

test('initVal converts array values without mutating the source', () => {
  const source = ['1', '2'];
  assert.deepEqual(initVal(source, { type: 'checkbox', dataType: 'number' }), [1, 2]);
  assert.deepEqual(source, ['1', '2']);
});

const numberColumn = { prop: 'tags', type: 'select', multiple: true, dataType: 'number' };
const numberDictionary = [{ value: 1, label: 'One' }, { value: 2, label: 'Two' }];

test('detail resolves labels without rewriting business values', () => {
  const row = { tags: ['1', '2'] };
  assert.equal(detail(row, numberColumn, {}, numberDictionary), 'One | Two');
  assert.deepEqual(row.tags, ['1', '2']);
});

test('normalization and dictionary labels accept frozen input arrays', () => {
  const source = Object.freeze(['1', '2']);
  assert.deepEqual(initVal(source, { type: 'checkbox', dataType: 'number' }), [1, 2]);
  assert.equal(detail({ tags: source }, numberColumn, {}, numberDictionary), 'One | Two');
});

function installSort(component, originalModel) {
  const previousWindow = global.window;
  let onEnd;
  global.window = { Sortable: { create(_element, options) { onEnd = options.onEnd; return {}; } } };
  const context = {
    get text() { return component.text; },
    set text(value) { component.text = value; },
    modelValue: originalModel,
    $refs: { main: { $el: { querySelectorAll: () => [{}] } } },
  };
  try {
    select.methods.setSort.call(context);
  } finally {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
  }
  return event => onEnd(event);
}

for (const [name, initial, options, expected] of [
  ['array', ['A', 'B', 'C'], { type: 'select', multiple: true }, ['B', 'C', 'A']],
  ['string', '1,2,3', { type: 'select', multiple: true, dataType: 'number' }, '2,3,1'],
  ['JSON', '[1,2,3]', { type: 'select', multiple: true, dataType: 'json' }, '[2,3,1]'],
]) {
  test(`select drag reorders ${name} through the existing model event chain`, async t => {
    const input = await mountInput(t, initial, options);
    const originalModel = Array.isArray(initial) ? Object.freeze([...initial]) : initial;
    const drag = installSort(input.component, originalModel);
    const count = input.updates.length;
    drag({ oldIndex: 0, newIndex: 2 });
    await flush();
    assert.deepEqual(input.model.value, expected);
    assert.deepEqual(originalModel, initial, 'The prop must remain unchanged');
    assert.equal(input.updates.length, count + 1);
    assert.deepEqual(input.errors, []);
    drag({ oldIndex: 2, newIndex: 0 });
    await flush();
    assert.deepEqual(input.model.value, initial);
    assert.equal(input.updates.length, count + 2);
  });
}

test('select drag ignores invalid indices, unchanged positions and nonarray local values', async t => {
  const input = await mountInput(t, ['A', 'B'], { type: 'select', multiple: true });
  const drag = installSort(input.component, Object.freeze(['A', 'B']));
  const count = input.updates.length;
  for (const event of [
    { oldIndex: -1, newIndex: 1 }, { oldIndex: 0, newIndex: -1 }, { oldIndex: 0, newIndex: 2 },
    { oldIndex: 2, newIndex: 0 }, { oldIndex: 0.5, newIndex: 1 },
    { oldIndex: 0, newIndex: '1' }, { oldIndex: 1, newIndex: 1 }, {}, null,
  ]) drag(event);
  await flush();
  assert.deepEqual(input.model.value, ['A', 'B']);
  assert.equal(input.updates.length, count);
  const nonarray = { text: 'A,B' };
  installSort(nonarray, 'A,B')({ oldIndex: 0, newIndex: 1 });
  assert.equal(nonarray.text, 'A,B');
});
