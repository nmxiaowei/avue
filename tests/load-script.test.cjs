const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');

function fixture() {
  const parent = {
    children: [],
    appendChild(node) { this.children.push(node); node.parentNode = this; },
    removeChild(node) { this.children.splice(this.children.indexOf(node), 1); node.parentNode = null; },
  };
  const document = {
    baseURI: 'https://example.test/page/', readyState: 'loading', body: parent, head: parent,
    getElementsByTagName: () => [parent],
    createElement(tag) {
      const listeners = {};
      return {
        tagName: tag.toUpperCase(), style: {}, async: false,
        addEventListener(name, listener) { (listeners[name] ||= new Set()).add(listener); },
        removeEventListener(name, listener) { listeners[name]?.delete(listener); },
        fire(name) { this['on' + name]?.({ type: name }); for (const listener of listeners[name] || []) listener({ type: name }); },
        remove() { this.parentNode?.removeChild(this); },
      };
    },
  };
  const loader = createSourceLoader({ globals: { document } });
  return { loadScript: loader.load('src/utils/util.ts').loadScript, parent, document };
}

test('concurrent script callers share completion until the resource has loaded', async () => {
  const { loadScript, parent } = fixture();
  let settled = 0;
  const one = loadScript('js', '/sdk.js').then(() => settled++);
  const two = loadScript('js', '/sdk.js').then(() => settled++);
  await Promise.resolve();
  assert.equal(settled, 0);
  assert.equal(parent.children.length, 1);
  parent.children[0].fire('load');
  await Promise.all([one, two]);
  assert.equal(settled, 2);
});

test('script errors reject all waiters and a later call retries with a new element', async () => {
  const { loadScript, parent } = fixture();
  const failed = assert.rejects(loadScript('js', '/sdk.js'), /加载失败|load/i);
  parent.children[0].fire('error');
  await failed;
  const retry = loadScript('js', '/sdk.js');
  assert.equal(parent.children.length, 1);
  parent.children[0].fire('load');
  await retry;
});

test('CSS deduplicates by href and script URLs match exactly', async () => {
  const { loadScript, parent } = fixture();
  const css1 = loadScript('css', '/theme.css');
  const css2 = loadScript('css', 'https://example.test/theme.css');
  assert.equal(parent.children.length, 1);
  const js1 = loadScript('js', '/sdk.js?v=1');
  const js2 = loadScript('js', '/sdk.js');
  assert.equal(parent.children.length, 3);
  parent.children.forEach(node => node.fire('load'));
  await Promise.all([css1, css2, js1, js2]);
});

test('resource timeout rejects and removes the failed resource so it can be retried', async () => {
  const { loadScript, parent } = fixture();
  await assert.rejects(loadScript('js', '/slow.js', 'body', 5), /超时|timeout/i);
  assert.equal(parent.children.length, 0);
  const retry = loadScript('js', '/slow.js');
  parent.children[0].fire('load');
  await retry;
});

test('already loaded external styles and synchronous scripts remain reusable', async () => {
  const { loadScript, parent, document } = fixture();
  const script = document.createElement('script');
  script.src = '/external.js';
  parent.appendChild(script);
  const link = document.createElement('link');
  link.href = '/external.css';
  link.sheet = {};
  parent.appendChild(link);
  document.readyState = 'complete';
  await Promise.all([loadScript('js', '/external.js'), loadScript('css', '/external.css')]);
  assert.equal(parent.children.length, 2);
});

test('externally managed async scripts retain reuse semantics without timeout or reinjection', async () => {
  const { loadScript, parent, document } = fixture();
  const external = document.createElement('script');
  external.async = true;
  external.src = '/external-async.js';
  parent.appendChild(external);
  await loadScript('js', '/external-async.js', 'body', 5);
  assert.equal(parent.children.length, 1);
  assert.equal(parent.children[0], external);
});
