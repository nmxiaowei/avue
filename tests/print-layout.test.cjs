const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');

const print = createSourceLoader({ globals: { document: {
  title: '当前页面', createTextNode: textContent => ({ textContent }),
} } }).load('src/utils/print.ts');

test('打印布局缺省值保留 A4、12mm 页边距和 12px 字号', () => {
  assert.deepEqual(print.normalizePrintLayout(), {
    paperSize: 'A4', orientation: 'portrait', margin: 12,
    fontSize: 12, showTitle: true, title: '',
  });
});

test('无效纸张、方向及非有限数值不会进入打印 CSS', () => {
  const options = {
    paperSize: '__proto__', orientation: 'landscape; color:red',
    margin: '1mm; color:red', fontSize: Infinity, title: 123,
  };
  assert.deepEqual(print.normalizePrintLayout(options), print.normalizePrintLayout());
  assert.doesNotMatch(print.getPrintLayoutCss(options), /color:red|Infinity|__proto__/);
  assert.equal(print.normalizePrintLayout({ margin: NaN, fontSize: NaN }).margin, 12);
});

test('页边距与字号设定有上下界，0mm 和有效小数正常保留', () => {
  assert.equal(print.normalizePrintLayout({ margin: -1 }).margin, 0);
  assert.equal(print.normalizePrintLayout({ margin: 100 }).margin, 40);
  assert.equal(print.normalizePrintLayout({ margin: 0 }).margin, 0);
  assert.equal(print.normalizePrintLayout({ margin: 8.5 }).margin, 8.5);
  assert.equal(print.normalizePrintLayout({ fontSize: 1 }).fontSize, 8);
  assert.equal(print.normalizePrintLayout({ fontSize: 40 }).fontSize, 24);
});

test('A4、A3、Letter 纸张的横纵方向尺寸符合实际 mm 尺寸', () => {
  for (const [paperSize, width, height] of [
    ['A4', 210, 297], ['A3', 297, 420], ['Letter', 215.9, 279.4],
  ]) {
    assert.deepEqual(print.getPrintPageSize({ paperSize }), { width, height });
    assert.deepEqual(print.getPrintPageSize({ paperSize, orientation: 'landscape' }), {
      width: height, height: width,
    });
  }
});

test('预览纸张尺寸和实际打印共享页边距字号，打印时清除屏幕 padding', () => {
  const css = print.getPrintLayoutCss({
    paperSize: 'Letter', orientation: 'landscape', margin: 8, fontSize: 16,
  });
  assert.match(css, /@page \{ size: Letter landscape; margin: 8mm;/);
  assert.match(css, /font: 16px\/1\.5/);
  assert.match(css, /width: 279\.4mm; min-height: 215\.9mm; padding: 8mm;/);
  assert.match(css, /@media print[\s\S]*padding: 0 !important;/);
});

// 这里只模拟表格的既有 DOM 读取边界，验证选择索引和分组列映射；
// 图片渲染与真实分页由浏览器验收。
class TestElement {
  constructor(text = '', options = {}) {
    this.textContent = text;
    this.innerHTML = text;
    this.classes = options.classes || [];
    this.classList = { contains: value => this.classes.includes(value) };
    this.colSpan = options.colSpan || 1;
    this.rowSpan = options.rowSpan || 1;
    this.action = options.action || false;
    this.attributes = [];
  }

  cloneNode() { return new TestElement(this.innerHTML); }
  querySelector(selector) {
    return selector === '.avue-crud__menu' && this.action ? new TestElement('操作按钮') : null;
  }
  querySelectorAll() { return []; }
  closest() { return { querySelector: () => new TestElement('原始报表标题') }; }
  matches(selector) { return selector === '.el-table'; }
}

class TestInput {
  constructor({ value = '', checked = false, type = 'text', initialValue = '', initialChecked = false } = {}) {
    Object.assign(this, { value, checked, type, initialValue, initialChecked });
  }
  cloneNode() {
    return new TestInput({ value: this.initialValue, checked: this.initialChecked, type: this.type });
  }
  replaceWith(node) { this.rendered = node.textContent; }
}

class TestTextarea {
  constructor(value = '', initialValue = '') { Object.assign(this, { value, initialValue }); }
  cloneNode() { return new TestTextarea(this.initialValue); }
  replaceWith(node) { this.rendered = node.textContent; }
}

class TestSelect {
  constructor(current = [], initial = []) {
    this.selectedOptions = current.map(text => ({ text }));
    this.initialOptions = initial;
  }
  cloneNode() { return new TestSelect(this.initialOptions); }
  replaceWith(node) { this.rendered = node.textContent; }
}

class TestFieldCell extends TestElement {
  constructor(fields) { super(); this.fields = fields; }
  get innerHTML() { return this.fields?.map(field => field.rendered ?? '<input>')?.join('|') || this.html || ''; }
  set innerHTML(value) { this.html = value; }
  cloneNode() { return new TestFieldCell(this.fields.map(field => field.cloneNode())); }
  querySelectorAll(selector) { return selector === 'input, textarea, select' ? this.fields : []; }
}

function makeTable({ empty = false, grouped = false } = {}) {
  const cell = (text, options) => new TestElement(text, options);
  const headers = grouped ? [
    { cells: [cell('', { classes: ['el-table-column--selection'], rowSpan: 2 }),
      cell('信息', { colSpan: 2 }), cell('操作', { rowSpan: 2 })] },
    { cells: [cell('名称'), cell('名称')] },
  ] : [
    { cells: [cell('', { classes: ['el-table-column--selection'] }),
      cell('名称'), cell('名称'), cell('操作')] },
  ];
  const headerTable = { tHead: { rows: headers } };
  const bodyRows = empty ? [] : [{
    cells: [cell(''), cell('第一个值'), cell('第二个值'), cell('操作按钮', { action: true })],
    classList: { contains: () => false }, querySelector: () => null,
  }];
  const bodyTable = { tBodies: [{ rows: bodyRows }] };
  const root = new TestElement();
  root.querySelector = selector => {
    if (selector === '.el-table__header-wrapper table') return headerTable;
    if (selector === '.el-table__body-wrapper table') return bodyTable;
    return null;
  };
  return root;
}

function withElement(run) {
  const constructors = {
    HTMLElement: TestElement, HTMLInputElement: TestInput,
    HTMLTextAreaElement: TestTextarea, HTMLSelectElement: TestSelect,
  };
  const previous = Object.fromEntries(Object.keys(constructors).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, constructors);
  try { run(); } finally {
    for (const key of Object.keys(constructors)) {
      if (previous[key] === undefined) delete globalThis[key];
      else globalThis[key] = previous[key];
    }
  }
}

test('同名叶子列按原始索引独立选择，选择列与操作列默认排除', () => withElement(() => {
  const table = makeTable();
  const columns = print.getTablePrintColumns(table);
  assert.deepEqual(columns, [{ index: 1, label: '名称' }, { index: 2, label: '名称' }]);
  assert.deepEqual(print.getTablePrintColumns(table, { columnIndexes: [2] }), columns);
  const html = print.buildTablePrintHtml(table, { columnIndexes: [2] });
  assert.match(html, /第二个值/);
  assert.doesNotMatch(html, /第一个值|操作按钮|<th>操作<\/th>/);
  assert.equal((html.match(/<th>名称<\/th>/g) || []).length, 1);
}));

test('跨行与分组表头的叶子索引不会因为控制列过滤偏移', () => withElement(() => {
  const table = makeTable({ grouped: true });
  assert.deepEqual(print.getTablePrintColumns(table), [
    { index: 1, label: '名称' }, { index: 2, label: '名称' },
  ]);
  const html = print.buildTablePrintHtml(table, { columnIndexes: [2] });
  assert.match(html, /第二个值/);
  assert.doesNotMatch(html, /第一个值|<th>信息<\/th>/);
}));

test('打印标题支持自动读取、显式清空、隐藏和转义，布局设置进入独立 HTML', () => withElement(() => {
  const table = makeTable();
  assert.match(print.buildTablePrintHtml(table), /<h1 class="avue-print__title">原始报表标题<\/h1>/);
  assert.doesNotMatch(print.buildTablePrintHtml(table, { title: '' }), /<h1 /);
  assert.doesNotMatch(print.buildTablePrintHtml(table, { showTitle: false }), /<h1 /);
  const html = print.buildTablePrintHtml(table, {
    title: '财务 <季度> & "汇总"', paperSize: 'A3', orientation: 'landscape', margin: 10, fontSize: 14,
  });
  assert.match(html, /财务 &lt;季度&gt; &amp; &quot;汇总&quot;/);
  assert.match(html, /@page \{ size: A3 landscape; margin: 10mm;/);
  assert.match(html, /<main class="avue-print__content">/);
}));

test('空选择不输出意外列，空数据按所选列数量生成占位单元格', () => withElement(() => {
  assert.equal(print.buildTablePrintHtml(makeTable(), { columnIndexes: [] }), undefined);
  assert.equal(print.buildTablePrintHtml(makeTable(), { columnIndexes: [100] }), undefined);
  const html = print.buildTablePrintHtml(makeTable({ empty: true }), {
    hiddenColumnLabels: ['操作'], columnIndexes: [1, 2], emptyText: '没有记录',
  });
  assert.match(html, /colspan="2">没有记录<\/td>/);
}));

test('打印表格从原节点读取实时输入、勾选和下拉值，不依赖克隆的初始状态', () => withElement(() => {
  const table = makeTable();
  const fields = [
    new TestInput({ value: '输入实时值', initialValue: '输入初始值' }),
    new TestTextarea('文本实时值', '文本初始值'),
    new TestInput({ checked: true, initialChecked: false, type: 'checkbox' }),
    new TestInput({ checked: false, initialChecked: true, type: 'radio' }),
    new TestSelect(['当前下拉值'], ['初始下拉值']),
    new TestSelect(['当前多选一', '当前多选二'], ['初始多选值']),
  ];
  table.querySelector('.el-table__body-wrapper table').tBodies[0].rows[0].cells[1] = new TestFieldCell(fields);
  const html = print.buildTablePrintHtml(table, { columnIndexes: [1] });
  assert.match(html, /<td>输入实时值\|文本实时值\|√\|\|当前下拉值\|当前多选一、当前多选二<\/td>/);
  assert.doesNotMatch(html, /初始值|初始下拉值|初始多选值|<input>/);
  assert.equal(fields[0].value, '输入实时值');
  assert.equal(fields[2].checked, true);
  assert.equal(fields[3].checked, false);
  assert.equal(fields.some(field => field.rendered !== undefined), false);
}));
