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
  instance.loadRows();
  return instance;
}

const copy = value => structuredClone(value);

test('the data operations example parses and every local browser resource exists', () => {
  assert.equal(inlineScripts.length, 1);
  for (const match of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/gi)) {
    if (!/^(?:https?:)?\/\//.test(match[1])) {
      assert.ok(fs.existsSync(path.resolve(path.dirname(filename), match[1])), match[1]);
    }
  }
  mountDemo();
});

test('the demo assigns fresh unique IDs and preserves bound values on import', async () => {
  const demo = mountDemo();
  const result = await demo.importRows([
    { id: 0, name: 'Imported A', profile: { city: 'A', note: 'Keep A' } },
    { id: 0, name: 'Imported B', profile: { city: 'B', note: 'Keep B' } },
  ], { filename: 'customers.xlsx' });
  assert.deepEqual(copy(result.insertedKeys), [12, 13]);
  assert.deepEqual(copy(demo.records.slice(-2).map(row => row.addressNote)), ['Keep A', 'Keep B']);
  assert.equal(new Set(demo.records.map(row => row.id)).size, demo.records.length);
});
