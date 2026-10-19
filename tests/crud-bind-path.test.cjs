const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');
const loader = createSourceLoader();
const batch = loader.load('src/core/crud-batch.ts');
const imports = loader.load('src/core/crud-import.ts');

test('equivalent binding paths and nested writes cannot overwrite the batch row key', () => {
  const columns = [
    { prop: 'alias', bind: '["id"]' },
    { prop: 'child', bind: 'id.code' },
    { prop: 'safe', bind: 'profile.id' },
  ];
  assert.deepEqual(batch.getBatchEditColumns(columns, 'id').map(column => column.prop), ['safe']);
});

test('literal dotted row keys remain distinct from nested binding paths', () => {
  const columns = [{ prop: 'nested', bind: 'profile.id' }, { prop: 'literal', bind: '["profile.id"]' }];
  assert.deepEqual(batch.getBatchEditColumns(columns, 'profile.id').map(column => column.prop), ['nested']);
  const eligible = batch.getBatchEditColumns(columns, 'profile.id');
  const patch = batch.createBatchPatch({ nested: 'New' }, ['nested'], eligible);
  const merged = batch.mergeBatchRow({ 'profile.id': 1, profile: { id: 'Old' } }, patch, ['nested'], eligible);
  assert.equal(merged['profile.id'], 1);
  assert.equal(merged.profile.id, 'New');
});

test('import mapping rejects equivalent binding targets', () => {
  assert.throws(() => imports.validateCrudImportMapping(['A', 'B'], ['first', 'second'], [
    { prop: 'first', bind: 'profile.name' }, { prop: 'second', bind: 'profile["name"]' },
  ]), { code: 'duplicateMapping' });
});

test('import mapping rejects binding ancestors and collisions with another column alias', () => {
  for (const columns of [
    [{ prop: 'first', bind: 'profile' }, { prop: 'second', bind: 'profile.name' }],
    [{ prop: 'profile' }, { prop: 'second', bind: 'profile.name' }],
    [{ prop: 'first', bind: 'second' }, { prop: 'second' }],
  ]) assert.throws(() => imports.validateCrudImportMapping(['A', 'B'], columns.map(column => column.prop), columns), { code: 'duplicateMapping' });
});

test('import mapping accepts independent siblings and an identical alias/bind on the same field', () => {
  assert.doesNotThrow(() => imports.validateCrudImportMapping(['A', 'B'], ['name', 'city'], [
    { prop: 'name', bind: 'name' }, { prop: 'city', bind: 'profile.city' },
  ]));
  assert.doesNotThrow(() => imports.validateCrudImportMapping(['A', 'B'], ['name', 'city'], [
    { prop: 'name', bind: 'profile.name' }, { prop: 'city', bind: 'profile.city' },
  ]));
});

test('batch selected fields reject equivalent, ancestor and alias binding collisions', () => {
  for (const columns of [
    [{ prop: 'first', bind: 'profile.name' }, { prop: 'second', bind: 'profile["name"]' }],
    [{ prop: 'first', bind: 'profile' }, { prop: 'second', bind: 'profile.name' }],
    [{ prop: 'first', bind: 'second' }, { prop: 'second' }],
  ]) {
    const props = columns.map(column => column.prop);
    const values = { [props[0]]: 'First', [props[1]]: 'Second' };
    assert.throws(() => batch.createBatchPatch(values, props, columns), { code: 'invalidFields' });
    assert.doesNotThrow(() => batch.createBatchPatch(values, [props[0]], columns));
  }
});

test('batch cross-field validation retains an unchanged alias when its optional binding is absent', async () => {
  const columns = [{ prop: 'name', bind: 'profile.name', required: true }, { prop: 'note' }];
  const result = await batch.previewBatchRows(batch.snapshotBatchRows([{ id: 1, name: 'Alice', note: 'Old' }]),
    { note: 'New' }, ['note'], columns);
  assert.deepEqual(result.rows[0].errors, []);
});

test('import transform preserves alias fallback when its binding is absent and honors explicit undefined clears', async () => {
  const sheet = { headers: ['Name'], rows: [{ values: { Name: 'Alice' }, rowNumber: 2 }], sheetName: 'Sheet' };
  const columns = [{ prop: 'name', bind: 'profile.name' }];
  const missing = await imports.previewCrudImport(sheet, ['name'], columns, {}, {
    transform: () => ({ name: 'Fallback', profile: {} }),
  });
  assert.equal(missing[0].row.name, 'Fallback');
  assert.deepEqual(missing[0].errors, []);
  const cleared = await imports.previewCrudImport(sheet, ['name'], columns, {}, {
    transform: () => ({ name: 'Fallback', profile: { name: undefined } }),
  });
  assert.equal(cleared[0].row.name, undefined);
  assert.equal(Object.hasOwn(cleared[0].row, 'name'), true);
  assert.equal(Object.hasOwn(cleared[0].row.profile, 'name'), true);
  assert.deepEqual(cleared[0].errors, []);
});
