const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');

const loader = createSourceLoader();
const component = loader.component('packages/element-plus/crud/dialog/dialog-excel.vue');
const { deepClone } = loader.load('src/utils/util.ts');

function exportFor(columns, selected, grouped = true) {
  const context = {
    crud: { columnOption: columns },
    form: { params: grouped ? ['headers'] : ['header'] },
    deepClone,
    $refs: { form: { getPropRef: () => ({ $refs: { temp: {
      getHalfList: () => selected === undefined ? context.form.prop : selected,
    } } }) } },
  };
  Object.assign(context, component.methods);
  context.getColumnOption();
  return context;
}

function groups() {
  return [
    { prop: 'first', label: '第一组', children: [
      { prop: 'a' }, { prop: 'b' },
      { prop: 'nested', label: '子组', children: [{ prop: 'c' }, { prop: 'd' }] },
    ] },
    { prop: 'second', label: '第二组', children: [{ prop: 'e' }, { prop: 'f' }] },
  ];
}

test('分组表头导出仅选择 c 时不会因为相邻移除漏出 b', () => {
  const columns = [{ prop: 'a' }, { prop: 'b' }, { prop: 'c' }];
  const context = exportFor(columns, ['c']);
  assert.deepEqual(context.getColumn(), [{ prop: 'c' }]);
  assert.deepEqual(context.columnOption, columns);
});

test('递归导出保留被选叶子的分组祖先且移除全部未选相邻列', () => {
  const columns = groups();
  const before = deepClone(columns);
  const context = exportFor(columns, ['c', 'f']);
  assert.deepEqual(context.getColumn(), [
    { prop: 'first', label: '第一组', children: [
      { prop: 'nested', label: '子组', children: [{ prop: 'c' }] },
    ] },
    { prop: 'second', label: '第二组', children: [{ prop: 'f' }] },
  ]);
  assert.deepEqual(columns, before);
  assert.deepEqual(context.columnOption, before);
});

test('getHalfList 包含父组时仍只导出实际选中子列，结果修改不影响源配置', () => {
  const columns = groups();
  const context = exportFor(columns, ['first', 'nested', 'c']);
  const result = context.getColumn();
  assert.deepEqual(result, [{ prop: 'first', label: '第一组', children: [
    { prop: 'nested', label: '子组', children: [{ prop: 'c' }] },
  ] }]);
  result[0].children[0].children[0].label = '仅修改导出配置';
  assert.equal(context.columnOption[0].children[2].children[0].label, undefined);
  assert.equal(columns[0].children[2].children[0].label, undefined);
});

test('空选择不导出残留列，平铺模式保持叶列顺序', () => {
  assert.deepEqual(exportFor(groups(), []).getColumn(), []);
  assert.deepEqual(exportFor(groups(), ['c', 'f'], false).getColumn(), [{ prop: 'c' }, { prop: 'f' }]);
});

test('非数组 children 不会绕过 showColumn/excel 排除或漏注册可导出叶列', () => {
  const columns = [
    { prop: 'hidden', showColumn: false, children: { column: [] } },
    { prop: 'excluded', excel: false, children: { column: [] } },
    { prop: 'allowed', children: { column: [{ prop: 'dynamicField' }] } },
    { prop: 'group', children: [
      { prop: 'hiddenChild', showColumn: false, children: { column: [] } },
      { prop: 'allowedChild', children: { column: [] } },
    ] },
  ];
  const before = deepClone(columns);
  const context = exportFor(columns);
  assert.deepEqual(context.form.prop, ['allowed', 'group', 'allowedChild']);
  assert.deepEqual(context.getColumn(), [
    { prop: 'allowed' }, { prop: 'group', children: [{ prop: 'allowedChild' }] },
  ]);
  assert.deepEqual(columns, before);
});

test('隐藏组和禁用导出的组会连同子列移除，缺省 prop 只写入导出副本', () => {
  const columns = [
    { prop: 'hiddenGroup', showColumn: false, children: [{ prop: 'hidden' }] },
    { prop: 'excludedGroup', excel: false, children: [{ prop: 'excluded' }] },
    { label: '未命名组', children: [{ prop: 'kept' }] },
  ];
  const context = exportFor(columns);
  assert.equal(context.columnOption.length, 1);
  assert.equal(typeof context.columnOption[0].prop, 'string');
  assert.equal(context.form.prop.includes('hidden'), false);
  assert.equal(context.form.prop.includes('excluded'), false);
  assert.deepEqual(context.getColumn()[0].children, [{ prop: 'kept' }]);
  assert.equal(Object.hasOwn(columns[2], 'prop'), false);
});
