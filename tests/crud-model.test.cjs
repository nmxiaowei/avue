const assert = require('node:assert/strict');
const test = require('node:test');
const { mountCrud, flush, snapshot, vue } = require('./helpers/crud-source.cjs');
const { toRaw, readonly } = vue;

const input = () => ({ id: 1, title: '初始标题', tags: ['标签'], nested: { value: 1 } });
const modelEvents = mounted => mounted.events.filter(event => ['update:modelValue', 'change'].includes(event.name));

test('CRUD prop/tableForm/事件载荷分离，深层修改不会隐式改 prop', async t => {
  const mounted = await mountCrud(input(), { consumeUpdates: false });
  t.after(() => mounted.unmount());
  assert.notEqual(toRaw(mounted.vm.tableForm), toRaw(mounted.parentValue.value));
  assert.notEqual(toRaw(mounted.vm.tableForm.nested), toRaw(mounted.parentValue.value.nested));
  mounted.vm.tableForm.nested.value = 2;
  mounted.vm.tableForm.tags.push('内部标签');
  await flush();
  assert.equal(mounted.parentValue.value.nested.value, 1);
  assert.deepEqual(snapshot(mounted.parentValue.value.tags), ['标签']);
  assert.equal(modelEvents(mounted).length, 0);
  mounted.vm.setVal();
  assert.deepEqual(modelEvents(mounted).map(event => event.name), ['update:modelValue', 'change']);
  const [update, change] = modelEvents(mounted);
  assert.notEqual(update.value, change.value);
  assert.notEqual(toRaw(update.value.nested), toRaw(mounted.vm.tableForm.nested));
  assert.notEqual(toRaw(update.value.nested), toRaw(mounted.vm.tableFormSnapshot.nested));
});

test('update/change 监听修改载荷不污染内部值、快照或另一事件', async t => {
  const mounted = await mountCrud(input(), {
    consumeUpdates: false,
    onUpdate(value) { value.nested.value = 900; value.tags.push('update 修改'); },
    onChange(value) { value.nested.value = 800; value.tags.push('change 修改'); },
  });
  t.after(() => mounted.unmount());
  mounted.vm.setVal();
  assert.equal(mounted.vm.tableForm.nested.value, 1);
  assert.equal(mounted.vm.tableFormSnapshot.nested.value, 1);
  assert.deepEqual(snapshot(mounted.vm.tableForm.tags), ['标签']);
  assert.deepEqual(snapshot(mounted.vm.tableFormSnapshot.tags), ['标签']);
  assert.equal(modelEvents(mounted)[1].snapshot.nested.value, 1);
  assert.deepEqual(modelEvents(mounted)[1].snapshot.tags, ['标签']);
  mounted.vm.setVal();
  assert.equal(modelEvents(mounted).length, 2);
});

test('Form 标准 update+change 只回传一次，深克隆 echo 不循环且同内容去重', async t => {
  const mounted = await mountCrud({}, { deepCopyEcho: true });
  t.after(() => mounted.unmount());
  mounted.vm.rowEdit(input(), 4);
  await flush();
  const value = { ...input(), title: 'Form 修改', tags: ['新标签'], nested: { value: 2 } };
  mounted.form.emitValue(value);
  await flush();
  assert.deepEqual(modelEvents(mounted).map(event => event.name), ['update:modelValue', 'change', 'update:modelValue', 'change']);
  assert.equal(mounted.vm.tableForm.title, 'Form 修改');
  assert.notEqual(toRaw(mounted.vm.tableForm), toRaw(value));
  assert.notEqual(toRaw(mounted.vm.tableForm.nested), toRaw(value.nested));
  mounted.form.emitValue(snapshot(value));
  await flush();
  assert.equal(modelEvents(mounted).length, 4);
  assert.deepEqual(mounted.warnings, []);
  assert.deepEqual(mounted.errors, []);
});

test('外部 modelValue 整体替换保留清空语义，同内容 echo 保持内部引用', async t => {
  const mounted = await mountCrud(input());
  t.after(() => mounted.unmount());
  const reference = toRaw(mounted.vm.tableForm);
  await mounted.replace(snapshot(input()));
  assert.equal(toRaw(mounted.vm.tableForm), reference);
  await mounted.replace({ title: '只剩标题' });
  assert.deepEqual(snapshot(mounted.vm.tableForm), { title: '只剩标题' });
  await mounted.replace({});
  assert.deepEqual(snapshot(mounted.vm.tableForm), {});
  assert.equal(modelEvents(mounted).length, 0);
});

test('父级替换后改回上次回传内容不会被错误去重', async t => {
  const mounted = await mountCrud(input());
  t.after(() => mounted.unmount());
  mounted.vm.setVal();
  await flush();
  await mounted.replace({ title: '外部替换 B', nested: { value: 2 } });
  mounted.vm.handleFormModelValue(input());
  await flush();
  assert.equal(mounted.parentValue.value.title, '初始标题');
  assert.equal(modelEvents(mounted).length, 4);
});

test('CRUD 的已回传 echo 不覆盖同一 tick 内后续编辑，直接编辑仍按 setVal 契约发布', async t => {
  const mounted = await mountCrud(input(), { deepCopyEcho: true });
  t.after(() => mounted.unmount());
  mounted.vm.tableForm.title = 'A';
  mounted.vm.setVal();
  mounted.vm.tableForm.title = 'B';
  mounted.vm.tableForm.nested.value = 2;
  await flush();
  assert.equal(mounted.vm.tableForm.title, 'B');
  assert.equal(mounted.vm.tableForm.nested.value, 2);
  assert.equal(mounted.parentValue.value.title, 'A');
  assert.equal(modelEvents(mounted).length, 2);
  mounted.vm.setVal();
  await flush();
  assert.equal(mounted.parentValue.value.title, 'B');
  assert.equal(mounted.parentValue.value.nested.value, 2);
  assert.equal(modelEvents(mounted).length, 4);

  await mounted.replace({ title: '外部替换 C' });
  assert.deepEqual(snapshot(mounted.vm.tableForm), { title: '外部替换 C' });
  await mounted.replace({ title: 'A' });
  assert.deepEqual(snapshot(mounted.vm.tableForm), { title: 'A' });
  await mounted.replace({});
  assert.deepEqual(snapshot(mounted.vm.tableForm), {});
});

test('实际 Form 接收 CRUD 同 tick 后续编辑并正常发布最新值，父级旧 echo 不会覆盖', async t => {
  const mounted = await mountCrud({}, { realForm: true, deepCopyEcho: true });
  t.after(() => mounted.unmount());
  mounted.vm.rowEdit(input(), 1);
  await flush();
  const before = modelEvents(mounted).length;
  mounted.vm.tableForm.title = 'A';
  mounted.vm.setVal();
  mounted.vm.tableForm.title = 'B';
  mounted.vm.tableForm.nested.value = 2;
  mounted.vm.tableForm.tags.push('B 标签');
  await flush();
  assert.equal(mounted.form.form.title, 'B');
  assert.equal(mounted.vm.tableForm.title, 'B');
  assert.equal(mounted.parentValue.value.title, 'B');
  assert.equal(mounted.parentValue.value.nested.value, 2);
  assert.deepEqual(snapshot(mounted.parentValue.value.tags), ['标签', 'B 标签']);
  assert.equal(modelEvents(mounted).length, before + 4);
  assert.deepEqual(mounted.warnings, []);
  assert.deepEqual(mounted.errors, []);
});

test('实际 CRUD 表单 control 修改父级其他字段时保留输入和联动结果', async t => {
  let parent;
  const mounted = await mountCrud({}, {
    realForm: true, deepCopyEcho: true,
    option: { column: [
      { prop: 'source', control: value => {
        if (parent) parent.value.target = value.toLowerCase();
        return {};
      } },
      { prop: 'target' },
    ] },
  });
  t.after(() => mounted.unmount());
  mounted.vm.rowEdit({ source: 'A', target: 'a' }, 1);
  await flush();
  parent = mounted.parentValue;
  mounted.form.setFieldValue(mounted.form.objectOption.source, 'B');
  await flush();
  assert.deepEqual(snapshot(parent.value), { source: 'B', target: 'b' });
  assert.deepEqual(snapshot(mounted.form.form), { source: 'B', target: 'b' });
  assert.deepEqual(mounted.errors, []);
});

test('每次 edit/view/copy 打开保持 update→change→beforeOpen 顺序和行隔离', async t => {
  const mounted = await mountCrud({});
  t.after(() => mounted.unmount());
  const row = input();
  mounted.vm.rowEdit(row, 2);
  await flush();
  assert.equal(mounted.vm.tableIndex, 2);
  assert.deepEqual(mounted.events.slice(0, 3).map(event => event.name), ['update:modelValue', 'change', 'beforeOpen']);
  mounted.vm.rowEdit(row, 2);
  await flush();
  assert.deepEqual(mounted.events.slice(3, 6).map(event => event.name), ['update:modelValue', 'change', 'beforeOpen']);
  mounted.vm.rowView(row, 3);
  await flush();
  assert.equal(mounted.vm.tableIndex, 3);
  assert.equal(mounted.dialog.boxType, 'view');
  mounted.vm.rowCopy(row);
  await flush();
  assert.equal(mounted.vm.tableIndex, -1);
  assert.equal(mounted.dialog.boxType, 'add');
  assert.equal(Object.hasOwn(mounted.vm.tableForm, 'id'), false);
  assert.equal(row.id, 1);
  mounted.vm.tableForm.nested.value = 50;
  assert.equal(row.nested.value, 1);
});

test('dialog initFun 和 row-save/row-update API 保持，提交载荷与内部隔离', async t => {
  const mounted = await mountCrud({});
  t.after(() => mounted.unmount());
  mounted.vm.rowEdit({ ...input(), $title: '展示标签' }, 8);
  await flush();
  assert.equal(mounted.vm.clearValidate('title'), 'cleared');
  assert.equal(mounted.vm.validate(), 'validated');
  assert.equal(mounted.vm.resetForm(false), 'reset');
  assert.equal(mounted.vm.validateField('title'), 'field validated');
  assert.equal(mounted.vm.getPropRef('title'), 'prop ref');
  assert.equal(mounted.vm.rowUpdate(), 'submitted');
  const update = mounted.events.find(event => event.name === 'row-update');
  assert.equal(update.args[1], 8);
  assert.equal(typeof update.args[2], 'function');
  assert.equal(typeof update.args[3], 'function');
  assert.equal(Object.hasOwn(update.args[0], '$title'), false);
  update.args[0].nested.value = 700;
  assert.equal(mounted.vm.tableForm.nested.value, 1);
  mounted.vm.rowCopy(input());
  await flush();
  assert.equal(mounted.vm.rowSave(), 'submitted');
  const save = mounted.events.find(event => event.name === 'row-save');
  assert.equal(typeof save.args[1], 'function');
  assert.equal(typeof save.args[2], 'function');
  save.args[0].nested.value = 600;
  assert.equal(mounted.vm.tableForm.nested.value, 1);
});

test('readonly 父级可编辑；hide 清空并保留关闭回传顺序', async t => {
  const mounted = await mountCrud(readonly(input()));
  t.after(() => mounted.unmount());
  mounted.vm.rowEdit(input(), 2);
  await flush();
  const before = mounted.events.length;
  let closed = false;
  mounted.dialog.hide(() => { closed = true; });
  await flush();
  assert.equal(closed, true);
  assert.equal(mounted.dialog.boxVisible, false);
  assert.equal(mounted.vm.tableIndex, -1);
  assert.deepEqual(snapshot(mounted.parentValue.value), {});
  assert.deepEqual(mounted.events.slice(before).map(event => event.name), ['update:modelValue', 'change']);
  assert.deepEqual(mounted.warnings, []);
});

test('实际 CRUD→Dialog→Form：父级深克隆数组/嵌套 echo、立即提交和快速详情保持最新值', async t => {
  const detail = { ...input(), title: '异步详情标题', tags: ['详情标签'], nested: { value: 9 }, releaseTime: '2030-01-01' };
  const mounted = await mountCrud({}, {
    realForm: true,
    deepCopyEcho: true,
    beforeOpen(done, _type, parentValue) {
      done();
      Promise.resolve().then(() => { parentValue.value = snapshot(detail); });
    },
  });
  t.after(() => mounted.unmount());
  mounted.vm.rowEdit(input(), 5);
  await flush();
  assert.deepEqual(snapshot(mounted.form.form), detail);
  assert.deepEqual(snapshot(mounted.vm.tableForm), detail);
  assert.deepEqual(snapshot(mounted.parentValue.value), detail);
  assert.notEqual(toRaw(mounted.form.form), toRaw(mounted.vm.tableForm));
  assert.notEqual(toRaw(mounted.vm.tableForm), toRaw(mounted.parentValue.value));
  assert.notEqual(toRaw(mounted.form.form.nested), toRaw(mounted.vm.tableForm.nested));
  assert.deepEqual(mounted.warnings, []);
  assert.deepEqual(mounted.errors, []);

  // Deliberately submit before awaiting a Vue tick after editing the real Form.
  mounted.form.form.title = '输入后立即提交';
  mounted.form.form.tags.push('用户追加标签');
  mounted.form.form.nested.value = 10;
  mounted.vm.rowUpdate();
  await flush();
  const update = mounted.events.find(event => event.name === 'row-update');
  assert.equal(update.args[0].title, '输入后立即提交');
  assert.deepEqual(update.args[0].tags, ['详情标签', '用户追加标签']);
  assert.deepEqual(update.args[0].nested, { value: 10 });
  assert.equal(update.args[0].releaseTime, '2030-01-01');
  assert.deepEqual(snapshot(mounted.vm.tableForm), snapshot(update.args[0]));
  assert.deepEqual(snapshot(mounted.parentValue.value), snapshot(update.args[0]));
  const count = modelEvents(mounted).length;
  await flush();
  assert.equal(modelEvents(mounted).length, count);
  assert.deepEqual(mounted.warnings, []);
  assert.deepEqual(mounted.errors, []);
});
