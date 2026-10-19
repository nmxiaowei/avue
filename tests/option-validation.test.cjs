const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');

const source = createSourceLoader();
const { validateOption } = source.load('src/core/option.ts');
const { loadLocalDic } = source.load('src/core/dic.ts');
const field = (prop, extra = {}) => ({ prop, label: prop, ...extra });

test('dictionary validation accepts arrays and synchronous or asynchronous functions without invoking them', async () => {
  let calls = 0;
  const entries = [{ value: 'A', label: 'Alpha' }];
  const option = { column: [
    field('array', { dicData: entries }),
    field('sync', { dicData: () => { calls++; return entries; } }),
    field('async', { dicData: async () => { calls++; return entries; } }),
    field('promiseFactory', { dicData: () => { calls++; return Promise.resolve(entries); } }),
    field('withoutDictionary'),
  ] };

  assert.deepEqual(validateOption(option, 'form'), []);
  assert.equal(calls, 0, 'Validation must not call user dictionary functions');
  const loaded = loadLocalDic(option);
  assert.deepEqual(loaded.data.array, entries);
  assert.deepEqual(loaded.data.sync, entries);
  assert.deepEqual(await loaded.pending, { async: entries, promiseFactory: entries });
  assert.equal(calls, 3, 'The real loader owns dictionary evaluation');
});

test('a direct Promise dictionary stays invalid because the runtime requires a function', async () => {
  const option = { column: [field('kind', { dicData: Promise.resolve([]) })] };
  const warnings = validateOption(option, 'form');
  assert.deepEqual(warnings.map(warning => warning.path), ['form.column[0].dicData']);
  assert.match(warnings[0].message, /dicData/);
  const loaded = loadLocalDic(option);
  assert.equal(Object.hasOwn(loaded.data, 'kind'), false);
  assert.deepEqual(await loaded.pending, {});
});

test('unsupported dictionary values retain a warning at their exact field paths', () => {
  for (const value of [null, {}, 'invalid', 1, false]) {
    const warnings = validateOption({ column: [field('kind', { dicData: value })] }, 'form');
    assert.deepEqual(warnings.map(warning => warning.path), ['form.column[0].dicData']);
  }
});

test('invalid object-form columns produce path warnings instead of throwing or becoming fields', () => {
  const column = {
    nil: null,
    missing: undefined,
    array: [],
    text: 'invalid',
    zero: 0,
    boolean: false,
    callback: () => {},
    date: new Date('2026-10-19T00:00:00Z'),
    valid: { label: 'Valid' },
  };
  const warnings = validateOption({ column }, 'crud');
  assert.deepEqual(warnings, Object.keys(column).filter(prop => prop !== 'valid').map(prop => ({
    path: `crud.column.${prop}`,
    message: '字段配置应为对象',
  })));
  assert.equal(column.valid.prop, undefined, 'Inferring a prop must not mutate the input');
  assert.equal(column.nil, null);
});

test('object columns retain inferred and explicit props without changing frozen configuration', () => {
  const column = Object.freeze({
    implicit: Object.freeze({ label: 'Implicit' }),
    mapped: Object.freeze({ prop: 'explicit', label: 'Explicit' }),
  });
  assert.deepEqual(validateOption({ column }, 'form'), []);
  assert.equal(column.implicit.prop, undefined);
  assert.equal(column.mapped.prop, 'explicit');
});

test('nested and group columns report malformed entries with their full paths', () => {
  const warnings = validateOption({
    column: [field('rows', { type: 'dynamic', children: { column: { bad: null, valid: { label: 'Child' } } } })],
    group: [null, { column: { missing: undefined, validGroup: { label: 'Group' } } }],
  }, 'form');
  assert.deepEqual(warnings, [
    { path: 'form.column[0].children.column.bad', message: '字段配置应为对象' },
    { path: 'form.group[0]', message: '分组配置应为对象' },
    { path: 'form.group[1].column.missing', message: '字段配置应为对象' },
  ]);
});

test('nested and group dictionaries accept functions just like root columns', () => {
  let called = false;
  const dictionary = () => { called = true; return Promise.resolve([]); };
  assert.deepEqual(validateOption({
    column: [field('rows', { type: 'dynamic', children: { column: { child: { label: 'Child', dicData: dictionary } } } })],
    group: [{ column: { grouped: { label: 'Grouped', dicData: dictionary } } }],
  }, 'form'), []);
  assert.equal(called, false);
});

test('duplicate props are still diagnosed across root, nested and grouped columns', () => {
  const warnings = validateOption({
    column: [
      field('same'),
      field('rows', { type: 'dynamic', children: { column: [field('same')] } }),
    ],
    group: [{ column: { duplicate: field('same') } }],
  }, 'form');
  assert.deepEqual(warnings.map(warning => warning.path), [
    'form.column[1].children.column[0]',
    'form.group[0].column.duplicate',
  ]);
  for (const warning of warnings) {
    assert.match(warning.message, /prop "same" 重复/);
    assert.match(warning.message, /form\.column\[0\]/);
  }
});

test('existing field validation still checks label, spans, type, rules, props and cascader', () => {
  const warnings = validateOption({
    span: 0,
    searchSpan: 25,
    column: [{ prop: 'bad', span: 25, searchSpan: 0, type: 'not-registered', rules: {}, props: [], cascader: 'child' }],
  }, 'form');
  assert.deepEqual(warnings.map(warning => warning.path), [
    'form.span', 'form.searchSpan', 'form.column[0]', 'form.column[0].span',
    'form.column[0].searchSpan', 'form.column[0].type', 'form.column[0].rules',
    'form.column[0].props', 'form.column[0].cascader',
  ]);
});

test('invalid root options, missing columns and malformed column containers retain warnings', () => {
  assert.deepEqual(validateOption(null, 'form'), [{ path: 'form', message: 'option 应为对象' }]);
  assert.deepEqual(validateOption({}, 'form'), [{ path: 'form.column', message: '缺少 column 配置' }]);
  assert.deepEqual(validateOption({ column: 'invalid' }, 'crud'), [{ path: 'crud.column', message: 'column 应为数组或对象格式' }]);
  assert.deepEqual(validateOption({ column: [null, 0] }, 'form'), [
    { path: 'form.column[0]', message: '字段配置应为对象' },
    { path: 'form.column[1]', message: '字段配置应为对象' },
  ]);
});
