const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');

function columnState(window) {
  return createSourceLoader({ globals: { window } }).load('src/core/column-state.ts');
}

for (const storageType of ['localStorage', 'sessionStorage']) {
  test(`${storageType} getter 被禁用时读取、保存、清除均安全降级`, () => {
    const window = {};
    Object.defineProperty(window, storageType, { get() { throw new Error('SecurityError: storage denied'); } });
    const state = columnState(window);
    assert.equal(state.loadColumnState('table', storageType), null);
    assert.doesNotThrow(() => state.saveColumnState('table', { version: 1, columns: [] }, storageType));
    assert.doesNotThrow(() => state.removeColumnState('table', storageType));
  });

  test(`${storageType} 可用时保持原有读写和删除协议`, () => {
    const values = new Map();
    const storage = {
      getItem: key => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
      removeItem: key => values.delete(key),
    };
    const state = columnState({ [storageType]: storage });
    const expected = { version: 1, columns: [{ prop: 'title', order: 0, width: 180, hide: false }] };
    state.saveColumnState('table', expected, storageType);
    assert.equal(values.has('AVUE_COLUMN_STATE:table'), true);
    assert.deepEqual(state.loadColumnState('table', storageType), expected);
    state.removeColumnState('table', storageType);
    assert.equal(state.loadColumnState('table', storageType), null);
  });
}

test('默认 storage getter 异常同样降级，缓存损坏及操作异常不影响调用方', () => {
  const deniedWindow = {};
  Object.defineProperty(deniedWindow, 'localStorage', { get() { throw new Error('denied'); } });
  const denied = columnState(deniedWindow);
  assert.equal(denied.loadColumnState('table'), null);
  assert.doesNotThrow(() => denied.saveColumnState('table', { version: 1, columns: [] }));
  assert.doesNotThrow(() => denied.removeColumnState('table'));

  const broken = columnState({ localStorage: {
    getItem: () => '{broken JSON',
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: () => { throw new Error('denied'); },
  } });
  assert.equal(broken.loadColumnState('table'), null);
  assert.doesNotThrow(() => broken.saveColumnState('table', { version: 1, columns: [] }));
  assert.doesNotThrow(() => broken.removeColumnState('table'));
});

test('storage 缺失时不持久化，列状态生成和恢复功能仍可使用', () => {
  const state = columnState({});
  assert.equal(state.loadColumnState('table'), null);
  assert.doesNotThrow(() => state.saveColumnState('table', { version: 1, columns: [] }));
  assert.doesNotThrow(() => state.removeColumnState('table'));
  const saved = state.createColumnState([{ prop: 'title', hide: true, width: 180 }]);
  assert.deepEqual(state.applyColumnState([{ prop: 'title' }], saved), [{ prop: 'title', hide: true, width: 180 }]);
});
