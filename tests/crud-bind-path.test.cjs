const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');
const loader = createSourceLoader();
const imports = loader.load('src/core/crud-import.ts');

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
