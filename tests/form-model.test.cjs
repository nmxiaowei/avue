const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mountForm, flush, vue } = require('./helpers/form-source.cjs');

const columns = [{ prop: 'title' }, { prop: 'tags', type: 'checkbox' }];
const clone = value => structuredClone(vue.toRaw(value));

test('form owns nested values; emits independent model and change payloads', async t => {
  const input = { title: 'row', tags: ['a'], nested: { value: 1 } };
  const form = await mountForm({ value: input, option: { column: columns } });
  t.after(() => form.unmount());
  assert.notEqual(vue.toRaw(form.vm.form), input);
  assert.notEqual(vue.toRaw(form.vm.form.tags), input.tags);
  form.vm.form.tags.push('b');
  form.vm.form.nested.value = 2;
  await flush();
  assert.deepEqual(input, { title: 'row', tags: ['a'], nested: { value: 1 } });
  assert.deepEqual(clone(form.model.value), { title: 'row', tags: ['a', 'b'], nested: { value: 2 } });
  form.model.value.nested.value = 3;
  await flush();
  assert.equal(form.vm.form.nested.value, 3);
  assert.equal(form.changes[form.changes.length - 2].nested.value, 2);
});

test('deep cloned parent echoes converge during initialization and editing', async t => {
  const form = await mountForm({
    value: { title: 'row', tags: ['a'], nested: { value: 1 } },
    option: { column: columns }, transform: clone,
  });
  t.after(() => form.unmount());
  assert.equal(form.updates.length, 1);
  form.vm.form.tags.push('b');
  form.vm.form.nested.value = 2;
  await flush();
  assert.equal(form.updates.length, 2);
  assert.deepEqual(form.model.value.tags, ['a', 'b']);
  assert.equal(form.model.value.nested.value, 2);
  assert.equal(form.warnings.some(message => /recursive/.test(message)), false);
});

test('detail replacement during initial model callback is not lost', async t => {
  let first = true;
  const form = await mountForm({
    value: { title: 'row', date: '2018-12-31' },
    option: { column: [{ prop: 'title' }, { prop: 'date' }] },
    transform(value) {
      if (!first) return value;
      first = false;
      return { title: 'detail', date: '2030-01-01', id: 1 };
    },
  });
  t.after(() => form.unmount());
  assert.equal(form.vm.form.title, 'detail');
  assert.equal(form.vm.form.date, '2030-01-01');
  form.vm.form.title = 'edited';
  form.vm.submit();
  await flush();
  assert.equal(form.submits[0].date, '2030-01-01');
  assert.equal(form.submits[0].title, 'edited');
});

test('successive external values use latest values and preserve root merge contract', async t => {
  const form = await mountForm({ value: { title: 'row', tags: ['a'], extra: 'kept' }, option: { column: columns } });
  t.after(() => form.unmount());
  form.model.value = { title: 'detail A', tags: ['b'] };
  form.model.value = { title: 'detail B', tags: ['c'], nested: { id: 3 } };
  await flush();
  assert.deepEqual(clone(form.vm.form), { title: 'detail B', tags: ['c'], extra: 'kept', nested: { id: 3 } });
  await form.replace({ title: 'partial' });
  assert.deepEqual(form.vm.form.tags, ['c']);
  assert.equal(form.vm.form.extra, 'kept');
});

test('equal parent replacements and setting a field to its current value do not emit again', async t => {
  const form = await mountForm({ value: { title: 'row', tags: ['a'] }, option: { column: columns } });
  t.after(() => form.unmount());
  const count = form.updates.length;
  await form.replace(clone(form.model.value));
  form.vm.setFieldValue(columns[1], ['a']);
  await flush();
  assert.equal(form.updates.length, count);
});

test('an emitted snapshot echo cannot overwrite a later local edit in the same tick', async t => {
  const form = await mountForm({ value: { title: 'initial' }, option: { column: [{ prop: 'title' }] } });
  t.after(() => form.unmount());
  form.vm.form.title = 'A';
  form.vm.setVal();
  form.vm.form.title = 'B';
  await flush();
  assert.equal(form.vm.form.title, 'B');
  assert.equal(form.model.value.title, 'B');
  assert.equal(form.updates.at(-1).title, 'B');
  assert.deepEqual(form.warnings, []);
});

test('a different external model still wins over local edits while an earlier echo is queued', async t => {
  const form = await mountForm({ value: { title: 'initial' }, option: { column: [{ prop: 'title' }] } });
  t.after(() => form.unmount());
  form.vm.form.title = 'A';
  form.vm.setVal();
  form.vm.form.title = 'B';
  form.model.value = { title: 'external C' };
  await flush();
  assert.equal(form.vm.form.title, 'external C');
  assert.equal(form.model.value.title, 'external C');
  assert.equal(form.updates.at(-1).title, 'external C');
  assert.deepEqual(form.warnings, []);
});

test('a subsequent external replacement may restore a previously emitted value', async t => {
  const form = await mountForm({ value: { title: 'initial' }, option: { column: [{ prop: 'title' }] } });
  t.after(() => form.unmount());
  form.vm.form.title = 'A';
  form.vm.setVal();
  const previous = clone(form.updates.at(-1));
  form.vm.form.title = 'B';
  await flush();
  assert.equal(form.model.value.title, 'B');
  await form.replace(previous);
  assert.equal(form.vm.form.title, 'A');
  assert.equal(form.model.value.title, 'A');
  assert.equal(form.updates.at(-1).title, 'A');
  assert.deepEqual(form.warnings, []);
});

test('frozen incoming model remains immutable while the local form is editable', async t => {
  const value = Object.freeze({ title: 'row', tags: Object.freeze(['a']), nested: Object.freeze({ id: 1 }) });
  const form = await mountForm({ value, option: { column: columns } });
  t.after(() => form.unmount());
  form.vm.form.tags.push('b');
  form.vm.form.nested.id = 2;
  await flush();
  assert.deepEqual(value.tags, ['a']);
  assert.equal(value.nested.id, 1);
  assert.equal(form.model.value.nested.id, 2);
});

test('missing-field defaults are independent of column values; explicit empty values remain explicit', async t => {
  const defaults = ['default'];
  const option = { column: [{ prop: 'tags', value: defaults, type: 'checkbox' }, { prop: 'title', value: 'default title' }] };
  const form = await mountForm({ value: { title: '' }, option });
  t.after(() => form.unmount());
  assert.equal(form.vm.form.title, '');
  assert.deepEqual(form.vm.form.tags, ['default']);
  form.vm.form.tags.push('new');
  await flush();
  assert.deepEqual(defaults, ['default']);
  assert.deepEqual(option.column[0].value, ['default']);
});

test('reset publishes cleared values before reset-change; configured preserved fields survive', async t => {
  const form = await mountForm({
    value: { id: 1, title: 'row', tags: ['a'], keep: 'yes' },
    option: { rowKey: 'id', filterParams: ['keep'], column: [...columns, { prop: 'id' }, { prop: 'keep' }] },
  });
  t.after(() => form.unmount());
  form.vm.resetForm();
  await flush();
  assert.deepEqual(clone(form.model.value), { id: 1, title: '', tags: [], keep: 'yes' });
  assert.deepEqual(form.resets[0], { id: 1, title: '', tags: [], keep: 'yes' });
});

test('form submit strips labels and gives handlers an isolated payload', async t => {
  const form = await mountForm({ value: { title: 'row', tags: ['a'], $title: 'label' }, option: { column: columns } });
  t.after(() => form.unmount());
  form.vm.submit();
  await flush();
  assert.equal(Object.hasOwn(form.submits[0], '$title'), false);
  form.submits[0].tags.push('mutated by submit handler');
  assert.deepEqual(form.vm.form.tags, ['a']);
});

test('external option changes install defaults for new fields without resetting edited values', async t => {
  const form = await mountForm({ value: { title: 'edited' }, option: { column: [{ prop: 'title' }] } });
  t.after(() => form.unmount());
  form.config.value = { column: [{ prop: 'title', value: 'default' }, { prop: 'added', value: ['new'] }] };
  await flush();
  assert.equal(form.vm.form.title, 'edited');
  assert.deepEqual(form.vm.form.added, ['new']);
});

test('a parent may decline an update without silently mutating its prop', async t => {
  const input = { title: 'row', tags: ['a'] };
  const form = await mountForm({ value: input, option: { column: columns }, acceptUpdates: false });
  t.after(() => form.unmount());
  form.vm.form.tags.push('b');
  await flush();
  assert.deepEqual(form.model.value.tags, ['a']);
  assert.deepEqual(form.updates.at(-1).tags, ['a', 'b']);
});
