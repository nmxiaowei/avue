const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');
const { renderer, hostNode, flush, deferred, vue } = require('./helpers/vue-renderer.cjs');

const load = createSourceLoader();
const {
  normalizeCrudImport, autoMapCrudImport, validateCrudImportMapping, convertCrudImportValue,
  previewCrudImport,
} = load('src/core/crud-import.ts');
const { cloneModel } = load('src/core/model.ts');
const { getCrudDataColumns } = load('src/core/crud-validation.ts');
const messages = load('src/locale/messages/crud-import.ts').default;
const sheet = (header, results, options) => normalizeCrudImport({ header, results, sheetName: '数据' }, options);
const basicColumns = () => [
  { prop: 'name', label: '姓名', required: true },
  { prop: 'count', label: '数量', type: 'number', rules: [{ type: 'number', min: 0, message: '数量不可小于0' }] },
];

test('表头按 prop 优先、label 自动匹配；歧义和重复目标不静默映射', () => {
  const columns = [{ prop: 'name', label: '姓名' }, { prop: 'count', label: '数量' }, { prop: 'alias', label: '姓名' }];
  assert.deepEqual(autoMapCrudImport(['NAME', '数量', '姓名'], columns), ['name', 'count', '']);
  assert.deepEqual(autoMapCrudImport(['name', 'NAME'], columns), ['name', '']);
  assert.throws(() => validateCrudImportMapping(['姓名', '别名'], ['name', 'name'], columns), error => error.code === 'duplicateMapping');
  assert.throws(() => validateCrudImportMapping(['姓名'], ['missing'], columns), error => error.code === 'invalidMapping');
  assert.throws(() => validateCrudImportMapping(['姓名'], [''], columns), error => error.code === 'mappingRequired');
});

test('文件检查拒绝重复/空表头、空文件和超限，保留实际工作表行号与零值', () => {
  assert.throws(() => sheet(['姓名', '姓名'], [{ 姓名: 'A' }]), error => error.code === 'duplicateHeader');
  assert.throws(() => sheet([' Name ', 'name'], [{ name: 'A' }]), error => error.code === 'duplicateHeader');
  assert.throws(() => sheet(['UNKNOWN 0'], [{}]), error => error.code === 'emptyHeader');
  assert.throws(() => sheet(['name'], []), error => error.code === 'noData');
  assert.throws(() => sheet(['name'], [{ name: 'A' }, { name: 'B' }], { maxRows: 1 }), error => error.code === 'tooManyRows');
  const values = { count: 0 };
  Object.defineProperty(values, '__rowNum__', { value: 7 });
  const normalized = sheet(['count'], [values, { count: '' }, { count: false }], { headerRow: 2 });
  assert.deepEqual(normalized.rows.map(row => row.rowNumber), [8, 6]);
  assert.deepEqual(normalized.rows.map(row => row.values.count), [0, false]);
});

test('普通数字、布尔、字典、JSON 和日期转换保留合法 0/false/Date，不改来源', () => {
  assert.equal(convertCrudImportValue('0', { type: 'number' }), 0);
  assert.equal(convertCrudImportValue(false, { type: 'switch' }), false);
  assert.equal(convertCrudImportValue('否', { type: 'switch' }), false);
  assert.equal(convertCrudImportValue('停用', { type: 'select' }, [{ value: false, label: '停用' }]), false);
  assert.equal(convertCrudImportValue('零', { type: 'select' }, [{ value: 0, label: '零' }]), 0);
  assert.equal(convertCrudImportValue('关闭', { type: 'switch' }, [{ value: 'N', label: '关闭' }]), 'N');
  assert.deepEqual(convertCrudImportValue('一,二', { type: 'checkbox' }, [{ value: 1, label: '一' }, { value: 2, label: '二' }]), [1, 2]);
  assert.deepEqual(convertCrudImportValue('[1,false]', { dataType: 'json' }), [1, false]);
  const date = new Date(2026, 9, 19, 12, 30, 0);
  assert.equal(convertCrudImportValue(date, { type: 'datetime' }), '2026-10-19 12:30:00');
  assert.equal(convertCrudImportValue('2026/10/19', { type: 'date' }), '2026-10-19');
  assert.equal(convertCrudImportValue('2026-10', { type: 'month' }), '2026-10');
  assert.equal(convertCrudImportValue('2026', { type: 'year' }), '2026');
  assert.equal(convertCrudImportValue(2026, { type: 'year' }), '2026');
  assert.equal(convertCrudImportValue('12:30', { type: 'time' }), '12:30:00');
  assert.equal(convertCrudImportValue(0, { type: 'date' }), '1899-12-30');
  assert.equal(date.getHours(), 12);
  assert.throws(() => convertCrudImportValue('2026-02-30', { type: 'date' }), error => error.code === 'invalidDate');
  assert.throws(() => convertCrudImportValue('2026-02-30T00:00:00Z', { type: 'date' }), error => error.code === 'invalidDate');
  assert.throws(() => convertCrudImportValue('bad', { type: 'number' }), error => error.code === 'invalidNumber');
  assert.throws(() => convertCrudImportValue('bad', { dataType: 'json' }), error => error.code === 'invalidJson');
  assert.throws(() => convertCrudImportValue('same', { type: 'select' }, [{ value: 1, label: 'same' }, { value: 2, label: 'same' }]), error => error.code === 'ambiguousDictionary');
  assert.throws(() => convertCrudImportValue('未加载选项', { type: 'select', dicUrl: '/remote' }), error => error.code === 'dictionaryUnavailable');
});

test('只允许可写普通字段；bind 建立嵌套值并执行真实 required 和异步 rules 校验', async () => {
  const columns = [
    { prop: 'name', label: '姓名', bind: 'profile.name', required: true },
    { prop: 'count', type: 'number', rules: [{ asyncValidator: async (_rule, value) => { if (value === 2) throw new Error('异步拒绝'); } }] },
    { prop: 'secret', readonly: true }, { prop: 'skip', import: false }, { prop: 'upload', type: 'upload' },
  ];
  assert.deepEqual(getCrudDataColumns(columns, 'import').map(column => column.prop), ['name', 'count']);
  const source = sheet(['姓名', '数量'], [{ 姓名: 'A', 数量: '0' }, { 姓名: '', 数量: '2' }]);
  const before = cloneModel(source);
  const preview = await previewCrudImport(source, ['name', 'count'], columns, {}, { requiredMessage: column => column.label + '必填' });
  assert.deepEqual(preview[0].row, { name: 'A', profile: { name: 'A' }, count: 0 });
  assert.deepEqual(preview[0].errors, []);
  assert.ok(preview[1].errors.some(error => error.prop === 'name' && error.message === '姓名必填'));
  assert.ok(preview[1].errors.some(error => error.prop === 'count' && error.message === '异步拒绝'));
  assert.deepEqual(source, before);
});

test('预览保留转换错误的行号字段、执行隔离的异步转换和自定义校验', async () => {
  const source = sheet(['姓名', '数量'], [{ 姓名: 'A', 数量: 'bad' }, { 姓名: 'B', 数量: '1' }]);
  const contexts = [];
  const preview = await previewCrudImport(source, ['name', 'count'], basicColumns(), {}, {
    filename: '导入.xlsx',
    async transform(row, context) { row.name += '加工'; contexts.push(context); },
    async validate(row) { return row.name === 'B加工' ? [{ prop: 'name', message: '业务不允许' }] : []; },
  });
  assert.equal(preview[0].rowNumber, 2);
  assert.deepEqual(preview[0].errors, [{ prop: 'count', code: 'invalidNumber' }]);
  assert.equal(preview[1].row.name, 'B加工');
  assert.deepEqual(preview[1].errors, [{ prop: 'name', message: '业务不允许' }]);
  assert.equal(contexts[0].filename, '导入.xlsx');
  assert.equal(contexts[0].sheetName, '数据');
  assert.equal(source.rows[1].values.姓名, 'B');
});

async function mountWizard(t, options = {}) {
  const component = createSourceLoader().component('packages/element-plus/crud/dialog/dialog-import.vue');
  component.render = () => null;
  const reference = vue.ref();
  const events = [];
  const crud = vue.reactive({
    propOption: options.columns || basicColumns(), DIC: options.dictionaries || {}, tableOption: options.tableOption || {},
    data: [{ original: true }], $: { vnode: { props: options.listener ? { onImportSubmit: options.listener } : {} } },
    $emit(name, ...args) {
      events.push({ name, args });
      if (name === 'import-submit') options.listener?.(...args);
    },
  });
  const app = renderer.createApp({ render: () => vue.h(component, { ref: reference }) });
  app.provide('crud', crud);
  app.config.globalProperties.$Export = { xlsx: options.xlsx || (async () => ({ header: ['姓名', '数量'], results: [{ 姓名: 'A', 数量: '0' }], sheetName: '数据' })) };
  app.mount(hostNode('root'));
  const wizard = reference.value;
  wizard.t = (key, params = {}) => String(messages['zh-cn'][key.split('.').pop()] || key).replace(/\{(\w+)\}/g, (_all, name) => params[name]);
  wizard.handleShow();
  t.after(() => app.unmount());
  return { wizard, crud, events, unmount: () => app.unmount() };
}

async function previewWizard(wizard) {
  await wizard.handleFileChange({ raw: { name: '导入.xlsx' } });
  wizard.step = 1;
  await wizard.validateRows();
}

test('真实向导 Options 接入现有 XLSX 参数、自动映射和分页预览，通过 Promise 方法提交', async t => {
  const calls = [];
  const fixture = await mountWizard(t, { tableOption: {
    importOptions: { headerRow: 2, sheetIndex: 1, maxRows: 3 },
    importMethod: async (rows, context) => { calls.push({ rows, context }); rows[0].name = '外部修改'; return { imported: 1 }; },
  } });
  const { wizard, crud, events } = fixture;
  await previewWizard(wizard);
  assert.deepEqual(cloneModel(wizard.mapping), ['name', 'count']);
  assert.equal(wizard.preview[0].rowNumber, 4);
  assert.equal(wizard.step, 2);
  assert.equal(wizard.canSubmit, true);
  wizard.submitImport();
  wizard.submitImport();
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].context.filename, '导入.xlsx');
  assert.equal(calls[0].context.sheetName, '数据');
  assert.deepEqual(calls[0].context.mapping, [{ source: '姓名', target: 'name' }, { source: '数量', target: 'count' }]);
  assert.equal(events.find(event => event.name === 'import-success').args[0][0].name, 'A');
  assert.equal(wizard.visible, false);
  assert.deepEqual(crud.data, [{ original: true }]);
});

test('错误行默认阻止提交，用户显式排除后只提交通过行，失败保留预览并可重试', async t => {
  let attempt = 0;
  const { wizard, events } = await mountWizard(t, {
    xlsx: async () => ({ header: ['姓名', '数量'], results: [{ 姓名: '', 数量: '2' }, { 姓名: 'A', 数量: '0' }], sheetName: '数据' }),
    listener(rows, done, fail) { attempt += 1; if (attempt === 1) fail(new Error('服务忙')); else done(rows.length); },
  });
  await previewWizard(wizard);
  assert.equal(wizard.invalidCount, 1);
  assert.equal(wizard.canSubmit, false);
  wizard.submitImport();
  assert.equal(attempt, 0);
  wizard.excludeInvalid = true;
  wizard.submitImport();
  assert.equal(attempt, 1);
  assert.equal(wizard.submitting, false);
  assert.equal(wizard.visible, true);
  assert.equal(wizard.preview.length, 2);
  assert.match(wizard.error, /服务忙/);
  wizard.submitImport();
  assert.equal(attempt, 2);
  assert.equal(events.find(event => event.name === 'import-submit').args[0].length, 1);
  assert.equal(wizard.visible, false);
});

test('没有真实 import-submit 监听时立即释放 loading，不静默修改数据', async t => {
  const { wizard, crud, events } = await mountWizard(t);
  await previewWizard(wizard);
  wizard.submitImport();
  assert.equal(wizard.submitting, false);
  assert.equal(wizard.visible, true);
  assert.match(wizard.error, /导入服务/);
  assert.equal(events.length, 0);
  assert.deepEqual(crud.data, [{ original: true }]);
});

test('选新文件和关闭后旧读取/校验结果失效，错误读取给出可恢复信息', async t => {
  const first = deferred();
  let reads = 0;
  const { wizard } = await mountWizard(t, { xlsx: () => {
    reads += 1;
    if (reads === 1) return first.promise;
    if (reads === 3) return Promise.reject(new Error('格式损坏'));
    return Promise.resolve({ header: ['姓名'], results: [{ 姓名: '新文件' }], sheetName: '新工作表' });
  } });
  const old = wizard.handleFileChange({ name: '旧文件.xlsx' });
  await wizard.handleFileChange({ name: '新文件.xlsx' });
  first.resolve({ header: ['姓名'], results: [{ 姓名: '旧文件' }], sheetName: '旧工作表' });
  await old;
  assert.equal(wizard.sheet.sheetName, '新工作表');
  await wizard.handleFileChange({ name: '损坏.xlsx' });
  assert.equal(wizard.sheet, null);
  assert.equal(wizard.parsing, false);
  assert.match(wizard.error, /格式损坏/);

  const validation = deferred();
  wizard.crud.tableOption.importOptions = { validate: () => validation.promise };
  await wizard.handleFileChange({ name: '可读.xlsx' });
  const pending = wizard.validateRows();
  wizard.handleClose();
  validation.resolve([]);
  await pending;
  assert.equal(wizard.visible, false);
  assert.equal(wizard.preview.length, 0);
  assert.equal(wizard.validating, false);
});

test('关闭或卸载后旧提交完成不会发 success，新窗口不被旧回调关闭', async t => {
  const pending = deferred();
  const { wizard, events } = await mountWizard(t, { tableOption: { importMethod: () => pending.promise } });
  await previewWizard(wizard);
  wizard.submitImport();
  await Promise.resolve();
  wizard.handleClose();
  wizard.handleShow();
  pending.resolve({ ok: true });
  await flush();
  assert.equal(wizard.visible, true);
  assert.equal(wizard.submitting, false);
  assert.equal(events.some(event => event.name === 'import-success'), false);
});

test('卸载后的旧读取和提交回调均失效，关闭先于提交微任务时不再发起导入', async t => {
  const parsing = deferred();
  const first = await mountWizard(t, { xlsx: () => parsing.promise });
  const reading = first.wizard.handleFileChange({ name: '旧文件.xlsx' });
  first.unmount();
  parsing.resolve({ header: ['姓名'], results: [{ 姓名: 'A' }], sheetName: '数据' });
  await reading;
  assert.equal(first.wizard.sheet, null);

  let done;
  const second = await mountWizard(t, { listener(_rows, callback) { done = callback; } });
  await previewWizard(second.wizard);
  second.wizard.submitImport();
  second.unmount();
  done({ ok: true });
  assert.equal(second.events.some(event => event.name === 'import-success'), false);

  let calls = 0;
  const third = await mountWizard(t, { tableOption: { importMethod: () => { calls += 1; } } });
  await previewWizard(third.wizard);
  third.wizard.submitImport();
  third.wizard.handleClose();
  await flush();
  assert.equal(calls, 0);
});

test('关闭向导后不继续为其余旧数据行启动异步校验', async t => {
  const pending = deferred();
  let calls = 0;
  const { wizard } = await mountWizard(t, {
    xlsx: async () => ({ header: ['姓名'], results: [{ 姓名: 'A' }, { 姓名: 'B' }], sheetName: '数据' }),
    tableOption: { importOptions: { validate: () => { calls += 1; return pending.promise; } } },
  });
  await wizard.handleFileChange({ name: '旧文件.xlsx' });
  const validation = wizard.validateRows();
  await flush();
  assert.equal(calls, 1);
  wizard.handleClose();
  pending.resolve([]);
  await validation;
  assert.equal(calls, 1);
  assert.deepEqual(cloneModel(wizard.preview), []);
});

test('预览通过后字段变为只读，同 tick 提交也必须拒绝旧预览', async t => {
  const { wizard, crud, events } = await mountWizard(t, { listener(_rows, done) { done(); } });
  await previewWizard(wizard);
  assert.equal(wizard.canSubmit, true);
  crud.propOption[0].readonly = true;
  wizard.submitImport();
  await flush();
  assert.equal(wizard.canSubmit, false);
  assert.equal(events.some(event => event.name === 'import-submit'), false);
  assert.equal(wizard.step, 1);
  assert.match(wizard.error, /重新校验/);
});

test('字典值变更使旧预览失效，重新校验后只能提交新值', async t => {
  const { wizard, crud, events } = await mountWizard(t, {
    columns: [{ prop: 'name', label: '姓名', type: 'select' }],
    dictionaries: { name: [{ value: 1, label: 'Alpha' }] },
    xlsx: async () => ({ header: ['姓名'], results: [{ 姓名: 'Alpha' }], sheetName: '数据' }),
    listener(_rows, done) { done(); },
  });
  await previewWizard(wizard);
  assert.equal(wizard.preview[0].row.name, 1);
  crud.DIC.name = [{ value: 2, label: 'Alpha' }];
  wizard.submitImport();
  await flush();
  assert.equal(events.length, 0);
  assert.equal(wizard.canSubmit, false);
  await wizard.validateRows();
  assert.equal(wizard.preview[0].row.name, 2);
  wizard.submitImport();
  assert.equal(events.find(event => event.name === 'import-submit').args[0][0].name, 2);
});

test('异步校验期间 schema 变化，旧校验完成不能恢复可提交状态', async t => {
  const pending = deferred();
  const { wizard, crud } = await mountWizard(t, { tableOption: { importOptions: { validate: () => pending.promise } } });
  await wizard.handleFileChange({ name: '旧文件.xlsx' });
  const validating = wizard.validateRows();
  await flush();
  crud.propOption[0].import = false;
  pending.resolve([]);
  await validating;
  await flush();
  assert.equal(wizard.preview.length, 0);
  assert.equal(wizard.canSubmit, false);
  assert.equal(wizard.validating, false);
});

test('已解析文件的行数限制或表头设置变更必须重选文件，不能用旧 sheet 绕过新限制', async t => {
  const { wizard, crud, events } = await mountWizard(t, {
    xlsx: async () => ({ header: ['姓名'], results: [{ 姓名: 'A' }, { 姓名: 'B' }], sheetName: '数据' }),
    listener(_rows, done) { done(); },
  });
  await previewWizard(wizard);
  assert.equal(wizard.preview.length, 2);
  crud.tableOption.importOptions = { maxRows: 1, headerRow: 1 };
  wizard.submitImport();
  await flush();
  assert.equal(events.length, 0);
  assert.equal(wizard.sheet, null);
  assert.equal(wizard.step, 0);
  assert.match(wizard.error, /重新选择文件/);
  await wizard.handleFileChange({ name: '重新选择.xlsx' });
  assert.equal(wizard.sheet, null);
  assert.match(wizard.error, /最多导入 1 行/);
});

test('读取期间更换工作表配置后，旧解析结果不可被当成新设置的数据', async t => {
  const pending = deferred();
  const { wizard, crud } = await mountWizard(t, { xlsx: () => pending.promise });
  const reading = wizard.handleFileChange({ name: '读取中.xlsx' });
  crud.tableOption.importOptions = { sheetName: '另一工作表' };
  pending.resolve({ header: ['姓名'], results: [{ 姓名: 'A' }], sheetName: '旧工作表' });
  await reading;
  assert.equal(wizard.sheet, null);
  assert.equal(wizard.parsing, false);
  assert.match(wizard.error, /重新选择文件/);
});

test('同 tick 原地修改深层 rules 后，不能凭缓存列定义提交旧预览', async t => {
  const { wizard, crud, events } = await mountWizard(t, { listener(_rows, done) { done(); } });
  await previewWizard(wizard);
  crud.propOption[1].rules[0].min = 10;
  wizard.submitImport();
  await flush();
  assert.equal(events.some(event => event.name === 'import-submit'), false);
  assert.equal(wizard.canSubmit, false);
  assert.match(wizard.error, /重新校验/);
});

test('同 tick 修改 bind 后旧预览失效，重新校验使用新的嵌套路径', async t => {
  const { wizard, crud, events } = await mountWizard(t, { listener(_rows, done) { done(); } });
  await previewWizard(wizard);
  crud.propOption[0].bind = 'profile.name';
  wizard.submitImport();
  await flush();
  assert.equal(events.some(event => event.name === 'import-submit'), false);
  assert.equal(wizard.canSubmit, false);
  await wizard.validateRows();
  assert.deepEqual(cloneModel(wizard.preview[0].row.profile), { name: 'A' });
});

test('同 tick 原地修改列 dicData 与已加载 DIC 的深层值，旧业务值均不可提交', async t => {
  for (const inline of [true, false]) {
    const dictionary = [{ value: 1, label: 'Alpha' }];
    const column = { prop: 'name', label: '姓名', type: 'select', ...(inline ? { dicData: dictionary } : {}) };
    const { wizard, crud, events } = await mountWizard(t, {
      columns: [column], dictionaries: inline ? {} : { name: dictionary },
      xlsx: async () => ({ header: ['姓名'], results: [{ 姓名: 'Alpha' }], sheetName: '数据' }),
      listener(_rows, done) { done(); },
    });
    await previewWizard(wizard);
    assert.equal(wizard.preview[0].row.name, 1);
    if (inline) crud.propOption[0].dicData[0].value = 2;
    else crud.DIC.name[0].value = 2;
    wizard.submitImport();
    await flush();
    assert.equal(events.some(event => event.name === 'import-submit'), false, inline ? 'inline dictionary' : 'loaded dictionary');
    await wizard.validateRows();
    assert.equal(wizard.preview[0].row.name, 2);
  }
});

test('三语导入词条键齐全', () => {
  const keys = Object.keys(messages['zh-cn']).sort();
  assert.deepEqual(Object.keys(messages.zh).sort(), keys);
  assert.deepEqual(Object.keys(messages.en).sort(), keys);
});

test('字典先保留精确值类型，仅唯一的兼容值可转换，歧义不按顺序取首项', async () => {
  const dictionary = [{ value: '1', label: '字符串一' }, { value: 1, label: '数字一' }];
  for (const values of [dictionary, [...dictionary].reverse()]) {
    assert.equal(convertCrudImportValue(1, { type: 'select' }, values), 1);
    assert.equal(convertCrudImportValue('1', { type: 'select' }, values), '1');
    assert.throws(() => convertCrudImportValue(' 1 ', { type: 'select' }, values), error => error.code === 'ambiguousDictionary');
  }
  assert.equal(convertCrudImportValue(false, { type: 'select' }, [{ value: 'false' }, { value: false }]), false);
  assert.equal(convertCrudImportValue(' 1 ', { type: 'select' }, [{ value: 1 }]), 1);
  const preview = await previewCrudImport(sheet(['status'], [{ status: 1 }]), ['status'], [{ prop: 'status', type: 'select', dicData: dictionary }]);
  assert.equal(preview[0].row.status, 1);
  assert.deepEqual(preview[0].errors, []);
});

test('Excel 数字日期序号正确处理 1900 年前两月，拒绝虚构的第60天', () => {
  assert.equal(convertCrudImportValue(1, { type: 'date' }), '1900-01-01');
  assert.equal(convertCrudImportValue(1.5, { type: 'datetime' }), '1900-01-01 12:00:00');
  assert.equal(convertCrudImportValue(59, { type: 'date' }), '1900-02-28');
  assert.equal(convertCrudImportValue(61, { type: 'date' }), '1900-03-01');
  assert.equal(convertCrudImportValue(46314, { type: 'date' }), '2026-10-19');
  assert.equal(convertCrudImportValue(0, { type: 'date' }), '1899-12-30');
  for (const serial of [60, 60.5]) {
    assert.throws(() => convertCrudImportValue(serial, { type: 'date' }), error => error.code === 'invalidDate');
  }
});

test('共享字段筛选尊重组限制、renderForm 和 Form 的显隐优先级', () => {
  const columns = [
    { label: '只读组', readonly: true, children: [{ prop: 'readonlyChild' }] },
    { label: '不可导入组', import: false, children: [{ prop: 'importChild' }] },
    { label: '不可批量组', batchEdit: false, children: [{ prop: 'batchChild' }] },
    { prop: 'rendered', renderForm: () => null },
    { prop: 'addHidden', addDisplay: false }, { prop: 'editHidden', editDisplay: false },
    { prop: 'explicitVisible', display: true, addDisplay: false, editDisplay: false },
    { prop: 'explicitHidden', display: false, addDisplay: true, editDisplay: true },
  ];
  assert.deepEqual(getCrudDataColumns(columns, 'import').map(column => column.prop), ['batchChild', 'editHidden', 'explicitVisible']);
  assert.deepEqual(getCrudDataColumns(columns, 'batch').map(column => column.prop), ['importChild', 'addHidden', 'explicitVisible']);
});

test('真实导入向导从原始列树继承组限制，而非从展平 propOption 丢失限制', async t => {
  const flat = [{ prop: 'name', label: '姓名' }, { prop: 'count', label: '数量', type: 'number' }, { prop: 'skip', label: '跳过' }];
  const { wizard } = await mountWizard(t, { columns: flat, tableOption: { column: [
    { label: '只读组', readonly: true, children: [flat[0]] },
    { label: '正常组', children: [flat[1]] },
    { label: '禁止导入组', import: false, children: [flat[2]] },
  ] } });
  await previewWizard(wizard);
  assert.deepEqual(wizard.columns.map(column => column.prop), ['count']);
  assert.deepEqual(cloneModel(wizard.mapping), ['', 'count']);
  assert.deepEqual(cloneModel(wizard.preview[0].row), { count: 0 });
});

test('原始组同 tick 变为只读或异步校验中禁止导入，旧预览均不能提交', async t => {
  for (const asynchronous of [false, true]) {
    const pending = deferred();
    const column = { prop: 'name', label: '姓名' };
    const { wizard, crud, events } = await mountWizard(t, {
      columns: [column], tableOption: {
        column: [{ label: '字段组', children: [column] }],
        importOptions: asynchronous ? { validate: () => pending.promise } : {},
      },
      xlsx: async () => ({ header: ['姓名'], results: [{ 姓名: 'A' }], sheetName: '数据' }),
      listener(_rows, done) { done(); },
    });
    await wizard.handleFileChange({ name: '导入.xlsx' });
    const validation = wizard.validateRows();
    if (asynchronous) {
      await flush();
      crud.tableOption.column[0].import = false;
      pending.resolve([]);
    } else {
      await validation;
      crud.tableOption.column[0].readonly = true;
      wizard.submitImport();
    }
    await validation;
    await flush();
    assert.equal(events.some(event => event.name === 'import-submit'), false);
    assert.equal(wizard.canSubmit, false);
    assert.equal(wizard.preview.length, 0);
    assert.deepEqual(cloneModel(wizard.columns), []);
  }
});

test('文件默认10MiB与自定义字节限制在读取前生效，临界大小允许读取', async t => {
  let reads = 0;
  const { wizard, crud } = await mountWizard(t, { xlsx: async () => {
    reads += 1;
    return { header: ['姓名'], results: [{ 姓名: 'A' }], sheetName: '数据' };
  } });
  await wizard.handleFileChange({ name: '过大.xlsx', size: 10 * 1024 * 1024 + 1 });
  assert.equal(reads, 0);
  assert.equal(wizard.parsing, false);
  assert.equal(wizard.sheet, null);
  assert.match(wizard.error, /10 MiB/);
  await wizard.handleFileChange({ name: '临界.xlsx', size: 10 * 1024 * 1024 });
  assert.equal(reads, 1);
  assert.ok(wizard.sheet);
  crud.tableOption.importOptions = { maxFileSize: 32 };
  await wizard.handleFileChange({ name: '配置限制.xlsx', size: 33 });
  assert.equal(reads, 1);
  assert.match(wizard.error, /32 B/);
  await wizard.handleFileChange({ name: '配置临界.xlsx', size: 32 });
  assert.equal(reads, 2);
  assert.ok(wizard.sheet);
  crud.tableOption.importOptions.maxFileSize = 16;
  wizard.validateRows();
  assert.equal(wizard.sheet, null);
  assert.match(wizard.error, /重新选择文件/);
});
