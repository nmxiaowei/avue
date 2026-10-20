const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const vm = require('node:vm');
const test = require('node:test');
const { createSourceLoader, repository } = require('./helpers/source-loader.cjs');

const entries = [
  { name: 'en', aliases: ['en'], globals: ['avueLocaleEn', 'en'] },
  { name: 'zh-cn', aliases: ['zh-cn'], globals: ['avueLocaleZhCn', 'zhCn'] },
  { name: 'zh', aliases: ['zh'], globals: ['avueLocaleZh', 'zh'] },
];
const bundles = new Map();
const copy = value => JSON.parse(JSON.stringify(value));

test.before(async () => {
  const { compileBrowserLocale } = await import(pathToFileURL(path.join(repository, 'build/browser-locale.mjs')));
  for (const entry of entries) {
    const sourcePath = path.join(repository, 'src/locale/lang', `${entry.name}.ts`);
    bundles.set(entry.name, await compileBrowserLocale(sourcePath, entry));
  }
});

for (const entry of entries) {
  test(`浏览器 ${entry.name} 语言脚本独立执行，包含导入消息并保留所有全局别名`, () => {
    const retained = {};
    const sandbox = { AVUE_LANG: { retained } };
    vm.runInNewContext(bundles.get(entry.name), sandbox);
    const locale = sandbox.AVUE_LANG[entry.name];
    const expected = createSourceLoader().load(`src/locale/lang/${entry.name}.ts`).default;
    assert.deepEqual(copy(locale), copy(expected));
    assert.equal(sandbox.AVUE_LANG.retained, retained);
    for (const name of entry.globals) assert.equal(sandbox[name], locale);
    assert.ok(locale.printPreview.title);
    assert.ok(locale.crud.import.title);
    assert.ok(locale.crud.queryView.title);
  });
}

test('三个浏览器语言包可以连续加载，并支持没有 globalThis 的 window 回退', () => {
  const sandbox = { globalThis: undefined, window: {} };
  for (const entry of entries) vm.runInNewContext(bundles.get(entry.name), sandbox);
  assert.deepEqual(Object.keys(sandbox.window.AVUE_LANG).sort(), ['en', 'zh', 'zh-cn']);
  for (const entry of entries) {
    assert.equal(sandbox.window[entry.globals[0]], sandbox.window.AVUE_LANG[entry.name]);
  }
});
