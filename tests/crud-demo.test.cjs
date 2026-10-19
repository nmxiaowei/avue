const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const filename = path.resolve(__dirname, '../examples/element-plus/crud/data-operations.html');
const html = fs.readFileSync(filename, 'utf8');
const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match => !/\bsrc\s*=/.test(match[1])).map(match => match[2]);

function mountDemo() {
  let component;
  const sandbox = {
    Vue: { createApp(options) { component = options; return { use() {}, mount() {} }; } },
    ElementPlus: {}, ElementPlusLocaleZhCn: {}, AVUE: {},
  };
  vm.runInNewContext(inlineScripts.join('\n'), sandbox, { filename });
  assert.ok(component, 'The real example must create a Vue app');
  const instance = { $refs: {}, $message: { success() {}, error() {} } };
  for (const [name, method] of Object.entries(component.methods)) instance[name] = method.bind(instance);
  Object.assign(instance, component.data.call(instance));
  instance.failOnce = false;
  instance.loadRows();
  return instance;
}

const copy = value => structuredClone(value);
const contextFor = (rows, fields, extra = {}) => ({
  rowKey: 'id', batchId: 'test-batch', attempt: 1,
  originals: copy(rows), keys: rows.map(row => row.id), fields, ...extra,
});

test('the data operations example parses and every local browser resource exists', () => {
  assert.equal(inlineScripts.length, 1);
  for (const match of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/gi)) {
    if (!/^(?:https?:)?\/\//.test(match[1])) {
      assert.ok(fs.existsSync(path.resolve(path.dirname(filename), match[1])), match[1]);
    }
  }
  mountDemo();
});

test('the demo assigns initial versions and fresh unique IDs and versions on import', async () => {
  const demo = mountDemo();
  assert.ok(demo.records.every(row => row.version === 1));
  const result = await demo.importRows([
    { id: 0, version: 99, name: 'Imported A', profile: { city: 'A', note: 'Keep A' } },
    { id: 0, version: 99, name: 'Imported B', profile: { city: 'B', note: 'Keep B' } },
  ], { filename: 'customers.xlsx' });
  assert.deepEqual(copy(result.insertedKeys), [12, 13]);
  assert.deepEqual(copy(demo.records.slice(-2).map(row => row.version)), [1, 1]);
  assert.equal(new Set(demo.records.map(row => row.id)).size, demo.records.length);
});

test('demo batches update selected paths on current records and preserve siblings and zero keys', async () => {
  const demo = mountDemo();
  const rows = copy(demo.records.slice(0, 1));
  const originalCityAlias = demo.records[0].city;
  demo.records[0].name = 'Current name';
  demo.records[0].profile.note = 'Current note';
  const result = await demo.batchRows(rows, { city: '新城市', enabled: false, amount: 0,
    profile: { city: '新城市', note: 'Must not replace current note' }, name: 'Unselected patch' },
  contextFor(rows, ['city', 'enabled', 'amount']));
  assert.deepEqual(copy(result.failures), []);
  const current = demo.records.find(row => row.id === 0);
  assert.equal(current.name, 'Current name');
  assert.equal(current.profile.note, 'Current note');
  assert.equal(current.profile.city, '新城市');
  assert.equal(current.city, originalCityAlias, 'Persist a bound field through its canonical path only');
  assert.equal(demo.data.find(row => row.id === 0).city, '新城市', 'Refresh the displayed alias from its binding');
  assert.equal(current.enabled, false);
  assert.equal(current.amount, 0);
  assert.equal(current.version, 2);
});

test('demo batches report deleted records and stale versions without overwriting current data', async () => {
  const demo = mountDemo();
  const rows = copy(demo.records.slice(0, 3));
  demo.records[0].name = 'Changed elsewhere';
  demo.records[0].version = 2;
  demo.records = demo.records.filter(row => row.id !== 1);
  const result = await demo.batchRows(rows, { name: 'Updated' }, contextFor(rows, ['name']));
  assert.deepEqual(copy(result.failures).map(item => item.key), [0, 1]);
  assert.ok(result.failures.every(item => item.message));
  assert.equal(demo.records.find(row => row.id === 0).name, 'Changed elsewhere');
  assert.equal(demo.records.some(row => row.id === 1), false);
  assert.equal(demo.records.find(row => row.id === 2).name, 'Updated');
  assert.equal(demo.records.find(row => row.id === 2).version, 2);
});

test('demo partial failures retry only pending rows and do not increment successful versions twice', async () => {
  const demo = mountDemo();
  demo.failOnce = true;
  const rows = copy(demo.records.slice(0, 2));
  const first = await demo.batchRows(rows, { name: 'Updated' }, contextFor(rows, ['name']));
  assert.deepEqual(copy(first.failures).map(item => item.key), [0]);
  assert.equal(demo.records[0].version, 1);
  assert.equal(demo.records[1].version, 2);
  const retryRows = rows.filter(row => first.failures.some(item => item.key === row.id));
  const second = await demo.batchRows(retryRows, { name: 'Updated' }, contextFor(retryRows, ['name'], { attempt: 2 }));
  assert.deepEqual(copy(second.failures), []);
  assert.equal(demo.records[0].version, 2);
  assert.equal(demo.records[1].version, 2);
  const replay = await demo.batchRows(retryRows, { name: 'Duplicated' }, contextFor(retryRows, ['name'], { attempt: 3 }));
  assert.deepEqual(copy(replay.failures).map(item => item.key), [0]);
  assert.equal(demo.records[0].name, 'Updated');
  assert.equal(demo.records[0].version, 2);
});

test('demo batches reject records without a usable original version', async () => {
  const demo = mountDemo();
  delete demo.records[0].version;
  const rows = copy(demo.records.slice(0, 1));
  const originalName = demo.records[0].name;
  const result = await demo.batchRows(rows, { name: 'Updated' }, contextFor(rows, ['name']));
  assert.deepEqual(copy(result.failures).map(item => item.key), [0]);
  assert.equal(demo.records[0].name, originalName);
});
