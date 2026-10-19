const assert = require('node:assert/strict');
const test = require('node:test');
const { pathToFileURL } = require('node:url');
const { createSourceLoader, repository } = require('./helpers/source-loader.cjs');
const { renderer, hostNode, flush, vue } = require('./helpers/vue-renderer.cjs');

async function mountInput(t, name, { value = [], ...inputProps } = {}) {
  const source = createSourceLoader();
  const component = source.component(`packages/element-plus/${name}/index.vue`);
  const { cloneModel } = source.load('src/core/model.ts');
  const model = vue.ref(value);
  const props = vue.ref(inputProps);
  const reference = vue.ref();
  const changes = [];
  const errors = [];
  component.render = () => vue.h('input');
  const app = renderer.createApp({ render() {
    return vue.h(component, {
      ref: reference, type: name, ...props.value, modelValue: model.value,
      'onUpdate:modelValue': value => { model.value = cloneModel(value); },
      onChange: value => changes.push(value),
    });
  } });
  Object.assign(app.config.globalProperties,
    source.load('src/utils/util.ts'), source.load('src/utils/validate.ts'), { $AVUE: {} });
  app.config.errorHandler = error => errors.push(error);
  app.mount(hostNode('root'));
  let mounted = true;
  const unmount = async () => { if (mounted) { mounted = false; app.unmount(); await flush(); } };
  t.after(unmount);
  await flush();
  assert.deepEqual(errors, []);
  return { vm: reference.value, model, props, changes, errors, unmount };
}

test('grouped select all uses enabled leaf options and preserves disabled selections', async t => {
  const input = await mountInput(t, 'select', {
    value: ['locked', 'groupLocked'], multiple: true, all: true,
    props: { groups: 'options', value: 'id', disabled: 'blocked' },
    dic: [
      { label: 'First', options: [{ id: 0 }, { id: 'locked', blocked: true }] },
      { label: 'Second', options: [{ id: false }] },
      { label: 'Disabled group', blocked: true, options: [{ id: 'groupLocked' }, { id: 'unselectedLocked' }] },
    ],
  });
  assert.equal(input.vm.isGroup, true);
  input.vm.checkChange(true); await flush();
  assert.deepEqual(input.model.value, ['locked', 'groupLocked', 0, false]);
  assert.equal(input.vm.checked, true);
  assert.equal(input.vm.indeterminate, false);
  input.model.value = ['locked', 'groupLocked', 0]; await flush();
  assert.equal(input.vm.checked, false);
  assert.equal(input.vm.indeterminate, true);
  input.vm.checkChange(false); await flush();
  assert.deepEqual(input.model.value, ['locked', 'groupLocked']);
  assert.equal(input.vm.indeterminate, false);
});

test('input-tree single checked and expanded keys preserve zero and false', async t => {
  const input = await mountInput(t, 'input-tree', { value: 0 });
  assert.deepEqual(input.vm.keysList, [0]);
  input.model.value = false; await flush();
  assert.deepEqual(input.vm.keysList, [false]);
});

for (const name of ['cascader', 'input-tree']) {
  test(`${name} discards lazy completions after dictionary replacement or unmount`, async t => {
    const callbacks = [];
    const input = await mountInput(t, name, {
      value: '', dic: [{ value: 'parent' }], lazy: true, emitPath: false,
      lazyLoad(_node, resolve) { callbacks.push(resolve); },
      treeLoad(_node, resolve) { callbacks.push(resolve); },
    });
    let resolved = 0;
    const start = () => name === 'cascader'
      ? input.vm.allProps.lazyLoad({ value: 'parent', level: 1 }, () => resolved++)
      : input.vm.handleLoad({ key: 'parent', level: 1 }, () => resolved++);
    start();
    input.props.value.dic = [{ value: 'parent', label: 'Replacement' }];
    await flush(); callbacks[0]([{ value: 'old-child' }]); await flush();
    assert.equal(resolved, 0);
    assert.equal(input.vm.netDic[0].children, undefined);
    start(); await input.unmount();
    callbacks[1]([{ value: 'unmounted-child' }]); await flush();
    assert.equal(resolved, 0);
    assert.equal(input.vm.netDic[0].children, undefined);
  });
}

test('cascader lazily attaches deep children to its local dictionary and exposes them in change events', async t => {
  const dictionary = [{ value: 'root', children: [{ value: 'nested' }] }];
  const children = [{ value: 0, label: 'Zero' }, { value: false, label: 'False' }];
  const input = await mountInput(t, 'cascader', {
    value: '', emitPath: false, lazy: true, dic: dictionary,
    lazyLoad(_node, resolve) { resolve(children); },
  });
  let resolved;
  input.vm.allProps.lazyLoad({ value: 'nested', level: 2 }, value => { resolved = value; });
  await flush();
  assert.deepEqual(input.vm.netDic[0].children[0].children, children);
  assert.deepEqual(resolved, children);
  assert.deepEqual(dictionary, [{ value: 'root', children: [{ value: 'nested' }] }]);
  input.vm.text = false;
  await flush();
  const change = input.changes.at(-1);
  assert.equal(change.item.label, 'False');
  assert.equal(change.dic[0].children[0].children[0].value, 0);
  input.vm.netDic[0].children[0].children[0].label = 'Local';
  assert.equal(children[0].label, 'Zero');
  assert.deepEqual(input.errors, []);
});

test('cascader uses Element node.value with custom dictionary keys and distinguishes zero from false', async t => {
  const { default: Node } = await import(pathToFileURL(`${repository}/node_modules/element-plus/es/components/cascader-panel/src/node.mjs`).href);
  const dictionary = [{ id: 0, title: 'Zero' }, { id: false, title: 'False' }];
  const props = { value: 'id', label: 'title', children: 'nodes' };
  const input = await mountInput(t, 'cascader', {
    value: '', props, dic: dictionary, lazy: true, emitPath: false,
    lazyLoad(_node, resolve) { resolve([{ id: 'leaf', title: 'Loaded' }]); },
  });
  const node = new Node(input.vm.netDic[1], { ...props, lazy: true, leaf: 'leaf' });
  assert.equal(node.value, false);
  input.vm.allProps.lazyLoad(node, () => {});
  await flush();
  assert.equal(input.vm.netDic[0].nodes, undefined);
  assert.equal(input.vm.netDic[1].nodes[0].id, 'leaf');
  assert.deepEqual(dictionary, [{ id: 0, title: 'Zero' }, { id: false, title: 'False' }]);
});

test('input-tree loads nested custom-key children locally and returns the selected event item', async t => {
  const dictionary = [{ id: 0, nodes: [{ id: false, title: 'Parent' }] }];
  const children = [{ id: 'leaf', title: 'Loaded' }];
  const input = await mountInput(t, 'input-tree', {
    value: '', props: { value: 'id', label: 'title', children: 'nodes' }, dic: dictionary,
    treeLoad(_node, resolve) { resolve(children); },
  });
  input.vm.handleLoad({ key: false, level: 2 }, () => {});
  await flush();
  assert.equal(input.vm.netDic[0].nodes[0].id, false, 'zero is a different node from false');
  assert.deepEqual(input.vm.netDic[0].nodes[0].nodes, children);
  assert.deepEqual(dictionary, [{ id: 0, nodes: [{ id: false, title: 'Parent' }] }]);
  input.vm.text = 'leaf';
  await flush();
  assert.equal(input.changes.at(-1).item.title, 'Loaded');
  assert.equal(input.changes.at(-1).dic[0].nodes[0].nodes[0].id, 'leaf');
  assert.deepEqual(input.errors, []);
});

test('root lazy results remain available in local dictionaries without modifying callback arrays', async t => {
  for (const name of ['cascader', 'input-tree']) {
    const children = [{ value: 0, label: 'Root' }];
    const input = await mountInput(t, name, {
      value: '', dic: [], lazy: true, emitPath: false,
      lazyLoad(_node, resolve) { resolve(children); },
      treeLoad(_node, resolve) { resolve(children); },
    });
    if (name === 'cascader') input.vm.allProps.lazyLoad({ root: true, level: 0 }, () => {});
    else input.vm.handleLoad({ level: 0 }, () => {});
    await flush();
    assert.deepEqual(input.vm.netDic, children);
    input.vm.netDic[0].label = 'Local';
    assert.equal(children[0].label, 'Root');
  }
});

test('input-tree parent selection honors disabled mappings and restores without mutating external dictionaries', async t => {
  const dictionary = [{ id: 'parent', blocked: false, nodes: [{ id: 0, blocked: false }] },
    { id: 'locked', blocked: true, nodes: [{ id: false }] }];
  const input = await mountInput(t, 'input-tree', {
    value: '', dic: dictionary, parent: false,
    props: { value: 'id', children: 'nodes', disabled: 'blocked' },
  });
  const isDisabled = data => typeof input.vm.treeProps.disabled === 'function'
    ? input.vm.treeProps.disabled(data) : Boolean(data[input.vm.treeProps.disabled]);
  assert.equal(isDisabled(input.vm.netDic[0]), true);
  assert.equal(isDisabled(input.vm.netDic[0].nodes[0]), false);
  assert.equal(isDisabled(input.vm.netDic[1]), true);
  input.props.value.parent = true;
  await flush();
  assert.equal(isDisabled(input.vm.netDic[0]), false);
  assert.equal(isDisabled(input.vm.netDic[1]), true, 'original disabled states survive a parent toggle');
  assert.deepEqual(dictionary, [{ id: 'parent', blocked: false, nodes: [{ id: 0, blocked: false }] },
    { id: 'locked', blocked: true, nodes: [{ id: false }] }]);
});

for (const name of ['checkbox', 'select']) {
  const allProp = name === 'select' ? 'checked' : 'checkAll';
  const partialProp = name === 'select' ? 'indeterminate' : 'isIndeterminate';
  test(`${name} all state considers only selected enabled options and reacts to dictionary changes`, async t => {
    const input = await mountInput(t, name, {
      value: ['locked'], all: true, multiple: true,
      dic: [{ value: 'locked', disabled: true }, { value: 0 }, { value: false }],
    });
    assert.equal(input.vm[allProp], false);
    assert.equal(input.vm[partialProp], false);
    input.model.value = ['locked', 0];
    await flush();
    assert.equal(input.vm[allProp], false);
    assert.equal(input.vm[partialProp], true);
    input.model.value = ['locked', 0, false];
    await flush();
    assert.equal(input.vm[allProp], true);
    assert.equal(input.vm[partialProp], false);
    input.model.value = [0];
    await flush();
    assert.equal(input.vm[allProp], false);
    assert.equal(input.vm[partialProp], true);
    input.props.value.dic = [{ value: 0 }];
    await flush();
    assert.equal(input.vm[allProp], true);
    input.props.value.dic = [];
    await flush();
    assert.equal(input.vm[allProp], false);
    assert.equal(input.vm[partialProp], false);
    assert.deepEqual(input.errors, []);
  });
  test(`${name} all toggles preserve disabled and unavailable selected values, including zero and false`, async t => {
    const input = await mountInput(t, name, {
      value: ['locked', 'missing'], all: true, multiple: true,
      props: { value: 'id', disabled: 'blocked' },
      dic: [{ id: 'locked', blocked: true }, { id: 0 }, { id: false }],
    });
    const toggle = name === 'select' ? input.vm.checkChange : input.vm.handleCheckAll;
    toggle(true);
    await flush();
    assert.deepEqual(input.model.value, ['locked', 'missing', 0, false]);
    assert.equal(input.vm[allProp], true);
    assert.equal(input.vm[partialProp], false);
    toggle(false);
    await flush();
    assert.deepEqual(input.model.value, ['locked', 'missing']);
    assert.equal(input.vm[allProp], false);
    assert.equal(input.vm[partialProp], false);
  });
  test(`${name} keeps string model serialization when using all`, async t => {
    const input = await mountInput(t, name, {
      value: 'locked', all: true, multiple: true,
      dic: [{ value: 'locked', disabled: true }, { value: 'A' }, { value: 'B' }],
    });
    const toggle = name === 'select' ? input.vm.checkChange : input.vm.handleCheckAll;
    toggle(true);
    await flush();
    assert.equal(input.model.value, 'locked,A,B');
    toggle(false);
    await flush();
    assert.equal(input.model.value, 'locked');
  });
}
