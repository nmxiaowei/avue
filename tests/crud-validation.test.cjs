const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');
const load = createSourceLoader();
const { getCrudDataColumns, validateCrudRow } = load('src/core/crud-validation.ts');

test('data operations use writable grouped leaves and preserve mode-specific exclusions', () => {
  const columns = [
    { children: [{ prop: 'name', rules: [{ required: true }] }, { prop: 'locked', readonly: true }] },
    { disabled: true, children: [{ prop: 'blocked' }] },
    { prop: 'onAdd', editDisabled: true }, { prop: 'onEdit', addDisabled: true },
    { prop: 'noImport', import: false }, { prop: 'noBatch', batchEdit: false },
    { prop: 'files', type: 'upload' }, { prop: 'custom', component: 'custom-input' },
  ];
  assert.deepEqual(getCrudDataColumns(columns, 'import').map(column => column.prop), ['name', 'onAdd', 'noBatch']);
  assert.deepEqual(getCrudDataColumns(columns, 'batch').map(column => column.prop), ['name', 'onEdit', 'noImport']);
  const result = getCrudDataColumns(columns, 'import');
  result[0].rules[0].required = false;
  assert.equal(columns[0].children[0].rules[0].required, true);
});

test('validation supports required, numeric rules and asynchronous cross-field validation', async () => {
  const columns = [
    { prop: 'name', required: true },
    { prop: 'age', rules: [{ type: 'number', min: 18, message: 'age' }] },
    { prop: 'confirm', rules: [{ asyncValidator: async (_rule, value, _callback, source) => {
      if (value !== source.password) throw new Error('mismatch');
    } }] },
  ];
  const errors = await validateCrudRow({ name: '', age: 17, password: 'one', confirm: 'two' }, columns, {
    requiredMessage: column => `${column.prop} required`,
  });
  assert.deepEqual(errors.map(error => error.prop).sort(), ['age', 'confirm', 'name']);
  assert.equal(errors.find(error => error.prop === 'name').message, 'name required');
  assert.deepEqual(await validateCrudRow({ name: 'A', age: 18, password: 'same', confirm: 'same' }, columns), []);
});

test('bound array paths and false or zero values validate without changing input or rules', async () => {
  const row = { items: [{ amount: 0 }], enabled: false, name: ' old ' };
  const rule = { required: true, type: 'string', trigger: 'blur', transform: value => value.trim() };
  const columns = [
    { prop: 'amount', bind: 'items[0].amount', rules: [{ type: 'number', required: true }] },
    { prop: 'enabled', rules: [{ type: 'boolean', required: true }] },
    { prop: 'name', rules: [rule] },
  ];
  assert.deepEqual(await validateCrudRow(row, columns), []);
  assert.equal(Object.hasOwn(row, 'amount'), false);
  assert.equal(row.name, ' old ');
  assert.equal(rule.trigger, 'blur');
});

test('validator exceptions become visible field errors rather than escaping validation', async (t) => {
  t.mock.method(console, 'error', () => {});
  const errors = await validateCrudRow({ name: 'A' }, [
    { prop: 'name', rules: [{ validator() { throw new Error('validation unavailable'); } }] },
  ]);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].prop, 'name');
  assert.match(errors[0].message, /validation unavailable/);
});

test('bound validation preserves alias-only rows and respects explicit nested clears', async () => {
  const columns = [{ prop: 'name', bind: 'profile["name"]', required: true }];
  assert.deepEqual(await validateCrudRow({ name: 'Alice' }, columns), []);
  const errors = await validateCrudRow({ name: 'Alice', profile: { name: undefined } }, columns);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].prop, 'name');
});
