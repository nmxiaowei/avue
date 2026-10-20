const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');

function eventNode(tagName = 'div') {
  const listeners = new Map();
  const attributes = new Map();
  const escape = value => String(value).replace(/[&<>\"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
  return {
    tagName: tagName.toUpperCase(), children: [], parentNode: null, style: {},
    get attributes() { return Array.from(attributes, ([name, value]) => ({ name, value })); },
    get loading() { return attributes.get('loading') || ''; },
    set loading(value) { attributes.set('loading', String(value)); },
    get options() { return this.children; },
    get outerHTML() {
      const attrs = Array.from(attributes, ([name, value]) => ` ${name}="${escape(value)}"`).join('');
      const content = escape(this.textContent || '') + this.children.map(child => child.outerHTML).join('');
      return `<${tagName}${attrs}>${['input', 'img', 'link'].includes(tagName) ? '' : `${content}</${tagName}>`}`;
    },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    getAttribute(name) { return attributes.get(name) ?? null; },
    removeAttribute(name) { attributes.delete(name); },
    addEventListener(name, callback, options) {
      if (!listeners.has(name)) listeners.set(name, new Map());
      listeners.get(name).set(callback, options?.once === true);
    },
    removeEventListener(name, callback) { listeners.get(name)?.delete(callback); },
    fire(name) {
      this['on' + name]?.({ type: name });
      for (const [callback, once] of Array.from(listeners.get(name) || [])) {
        if (once) listeners.get(name).delete(callback);
        callback({ type: name });
      }
    },
    listenerCount() { return Array.from(listeners.values()).reduce((sum, items) => sum + items.size, 0); },
    appendChild(node) {
      node.remove?.();
      this.children.push(node);
      node.parentNode = this;
      return node;
    },
    removeChild(node) {
      const index = this.children.indexOf(node);
      if (index >= 0) this.children.splice(index, 1);
      node.parentNode = null;
      return node;
    },
    remove() { this.parentNode?.removeChild(this); },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
    querySelectorAll(selector) {
      const names = selector.split(',').map(value => value.trim().toUpperCase());
      const descendants = this.children.flatMap(child => [child, ...child.querySelectorAll('*')]);
      return descendants.filter(node => names.includes('*') || names.includes(node.tagName));
    },
    closest() { return null; },
    cloneNode() {
      const clone = Object.defineProperties(Object.create(Object.getPrototypeOf(this)), Object.getOwnPropertyDescriptors(eventNode(tagName)));
      for (const [name, value] of attributes) clone.setAttribute(name, value);
      for (const name of ['value', 'checked', 'selected', 'type', 'textContent']) {
        if (name in this) clone[name] = this[name];
      }
      this.children.forEach(child => clone.appendChild(child.cloneNode(true)));
      return clone;
    },
  };
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function flush() {
  for (let turn = 0; turn < 12; turn++) await Promise.resolve();
}

function fixture(t, fixtureOptions = {}) {
  const globalNames = ['HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement'];
  const previous = new Map(globalNames.map(name => [name, globalThis[name]]));
  class PrintableElement {}
  globalThis.HTMLElement = PrintableElement;
  for (const name of globalNames.slice(1)) globalThis[name] = class extends PrintableElement {};
  const sourceTag = fixtureOptions.sourceTag || 'div';
  const sourceClass = { input: globalThis.HTMLInputElement, textarea: globalThis.HTMLTextAreaElement, select: globalThis.HTMLSelectElement }[sourceTag] || PrintableElement;
  const source = Object.defineProperties(new sourceClass(), Object.getOwnPropertyDescriptors(eventNode(sourceTag)));
  fixtureOptions.setupSource?.(source);
  const body = eventNode('body');
  const frames = [];
  const previews = [];
  const htmlCalls = [];
  const timers = new Map();
  let timerId = 0;
  const frameDoc = {
    images: fixtureOptions.images || [], fonts: { ready: fixtureOptions.fonts || Promise.resolve() },
    head: eventNode('head'), body: eventNode('body'),
    querySelector() { return null; }, querySelectorAll() { return []; },
    createElement: tag => eventNode(tag),
  };
  const document = {
    body, head: eventNode('head'), documentElement: eventNode('html'),
    baseURI: 'https://example.test/demo/', title: '测试表格', activeElement: null,
    querySelector: selector => selector === '#print-target' ? source : null,
    querySelectorAll: () => [],
    createElement(tag) {
      const node = eventNode(tag);
      if (tag === 'iframe') {
        node.contentDocument = frameDoc;
        node.contentWindow = Object.assign(eventNode('window'), {
          document: frameDoc, printCalls: 0, focus() {}, print() { this.printCalls += 1; },
        });
        frames.push(node);
      }
      return node;
    },
  };
  const window = Object.assign(eventNode('window'), {
    setTimeout(callback, delay) { timers.set(++timerId, { callback, delay }); return timerId; },
    clearTimeout(id) { timers.delete(id); },
  });
  const printUtils = createSourceLoader().load('src/utils/print.ts');
  const mocks = {
    'utils/print': {
      ...printUtils,
      getTablePrintColumns: () => fixtureOptions.columns ?? [{ index: 1, label: '姓名' }, { index: 2, label: '科室' }],
      buildTablePrintHtml(_source, options) {
        htmlCalls.push({ ...options });
        if (fixtureOptions.buildHtml) return fixtureOptions.buildHtml(options);
        return '<!DOCTYPE html><html><body><table><tr><td>测试</td></tr></table></body></html>';
      },
    },
    './preview': {
      createPrintPreview(options) {
        const host = eventNode('section');
        body.appendChild(host);
        const preview = {
          options, host, states: [], closed: 0,
          mountFrame(frame) { host.appendChild(frame); },
          setState(state, error) { this.states.push({ state, error }); },
          close() { this.closed += 1; host.remove(); },
        };
        previews.push(preview);
        return preview;
      },
    },
  };
  const Print = createSourceLoader({ mocks, globals: { document, window } }).load('src/plugin/print/index.ts').default;
  const controllers = [];
  const start = (options = {}, constructor = false) => {
    const instance = constructor ? new Print(source, options) : Print(source, options);
    controllers.push(instance);
    return instance;
  };
  t.after(() => {
    controllers.forEach(instance => instance.destroy?.());
    for (const [name, value] of previous) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  return {
    Print, source, start, frames, previews, frameDoc, timers, htmlCalls,
    runTimers(minimumDelay = 0) {
      const due = Array.from(timers).filter(([, timer]) => timer.delay >= minimumDelay);
      for (const [id, timer] of due) {
        if (!timers.has(id)) continue;
        timers.delete(id);
        timer.callback();
      }
    },
  };
}

test('打印预览默认仅准备内容，用户确认后才打印并防止重复点击', async t => {
  const env = fixture(t);
  let ready = 0;
  let before = 0;
  const instance = env.start({ onReady: () => ready++, onBeforePrint: () => before++ });
  const frame = env.frames[0];
  assert.equal(instance.state, 'loading');
  assert.equal(instance.print(), false);
  frame.fire('load');
  frame.fire('load');
  await flush();
  assert.equal(instance.state, 'ready');
  assert.equal(ready, 1);
  assert.equal(before, 0);
  assert.equal(frame.contentWindow.printCalls, 0);
  assert.equal(instance.print(), true);
  assert.equal(instance.print(), false);
  assert.equal(before, 1);
  assert.equal(frame.contentWindow.printCalls, 1);
});

test('系统打印对话框结束后可再次调整，afterprint 只回调一次', async t => {
  const env = fixture(t);
  let after = 0;
  const instance = env.start({ onAfterPrint: () => after++ });
  const frame = env.frames[0];
  frame.fire('load');
  await flush();
  instance.print();
  frame.contentWindow.fire('afterprint');
  frame.contentWindow.fire('afterprint');
  assert.equal(after, 1);
  assert.equal(instance.state, 'ready');
  assert.equal(instance.print(), true);
  assert.equal(frame.contentWindow.printCalls, 2);
});

test('关闭或销毁加载中的预览后，迟到加载回调不会触发打印或准备回调', async t => {
  for (const action of ['close', 'destroy']) {
    const env = fixture(t);
    let ready = 0;
    let closed = 0;
    const instance = env.start({ preview: false, onReady: () => ready++, onClose: () => closed++ });
    const frame = env.frames[0];
    const delayedLoad = frame.onload;
    instance[action]();
    instance.close();
    instance.destroy();
    delayedLoad?.({ type: 'load' });
    frame.fire('load');
    await flush();
    env.runTimers();
    assert.equal(instance.state, 'closed');
    assert.equal(ready, 0);
    assert.equal(closed, 1);
    assert.equal(frame.contentWindow.printCalls, 0);
    assert.equal(frame.parentNode, null);
    assert.equal(env.timers.size, 0);
  }
});

test('onReady 或 onBeforePrint 中关闭实例会阻止后续自动或手动打印', async t => {
  for (const callback of ['onReady', 'onBeforePrint']) {
    const env = fixture(t);
    let instance;
    instance = env.start({ preview: callback !== 'onReady', [callback]: () => instance.close() });
    const frame = env.frames[0];
    frame.fire('load');
    await flush();
    if (callback === 'onBeforePrint') assert.equal(instance.print(), false);
    assert.equal(instance.state, 'closed');
    assert.equal(frame.contentWindow.printCalls, 0);
  }
});

test('资源和字体就绪前保持加载，每张图片的 load/error 仅结算一次', async t => {
  const firstImage = Object.assign(eventNode('img'), { complete: false });
  const secondImage = Object.assign(eventNode('img'), { complete: false });
  const fonts = deferred();
  const env = fixture(t, { images: [firstImage, secondImage], fonts: fonts.promise });
  let ready = 0;
  const instance = env.start({ onReady: () => ready++ });
  env.frames[0].fire('load');
  firstImage.fire('load');
  firstImage.fire('error');
  fonts.resolve();
  await flush();
  assert.equal(instance.state, 'loading');
  assert.equal(ready, 0);
  secondImage.fire('error');
  await flush();
  assert.equal(instance.state, 'ready');
  assert.equal(ready, 1);
  assert.equal(firstImage.listenerCount(), 0);
  assert.equal(secondImage.listenerCount(), 0);
});

test('资源加载超时只报错一次并清理等待，迟到资源不产生打印', async t => {
  const image = Object.assign(eventNode('img'), { complete: false });
  const env = fixture(t, { images: [image] });
  const errors = [];
  const instance = env.start({ timeout: 5, onError: error => errors.push(error) });
  const frame = env.frames[0];
  frame.fire('load');
  env.runTimers();
  image.fire('load');
  frame.fire('error');
  await flush();
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /超时/);
  assert.equal(instance.state, 'error');
  assert.equal(image.listenerCount(), 0);
  assert.equal(env.timers.size, 0);
  assert.equal(frame.contentWindow.printCalls, 0);
});

test('调整中旧资源完成不会清除新一轮加载，onReady 不因调整重复触发', async t => {
  const firstFonts = deferred();
  const secondFonts = deferred();
  const env = fixture(t, { fonts: firstFonts.promise });
  let ready = 0;
  const instance = env.start({ onReady: () => ready++ });
  const frame = env.frames[0];
  frame.fire('load');
  instance.updateLayout({ orientation: 'landscape' });
  env.runTimers();
  env.frameDoc.fonts.ready = secondFonts.promise;
  frame.fire('load');
  firstFonts.resolve();
  await flush();
  assert.equal(instance.state, 'loading');
  assert.equal(ready, 0);
  secondFonts.resolve();
  await flush();
  assert.equal(instance.state, 'ready');
  assert.equal(ready, 1);
  instance.updateLayout({ fontSize: 16 });
  env.runTimers();
  frame.fire('load');
  await flush();
  assert.equal(ready, 1);
  assert.equal(env.frames.length, 1);
  assert.equal(env.htmlCalls.at(-1).fontSize, 16);
});

test('打印 fallback 只解锁预览，不声称打印成功', async t => {
  const env = fixture(t);
  let after = 0;
  const instance = env.start({ onAfterPrint: () => after++ });
  env.frames[0].fire('load');
  await flush();
  instance.print();
  env.runTimers(60000);
  assert.equal(after, 0);
  assert.equal(instance.state, 'ready');
  assert.equal(instance.print(), true);
});

test('函数与 new 历史调用均可显式关闭预览并自动打印，fallback 不触发成功回调', async t => {
  for (const constructor of [false, true]) {
    const env = fixture(t);
    let after = 0;
    const instance = env.start({ preview: false, onAfterPrint: () => after++ }, constructor);
    const frame = env.frames[0];
    frame.fire('load');
    await flush();
    assert.equal(frame.contentWindow.printCalls, 1);
    assert.equal(instance.state, 'printing');
    env.runTimers(60000);
    assert.equal(after, 0);
    assert.equal(instance.state, 'closed');
    assert.equal(frame.parentNode, null);
  }
});

test('打印方法抛错时进入可见错误态并释放锁，关闭后不留定时器', async t => {
  const env = fixture(t);
  const errors = [];
  const instance = env.start({ onError: error => errors.push(error) });
  const frame = env.frames[0];
  frame.fire('load');
  await flush();
  frame.contentWindow.print = () => { throw new Error('打印接口失败'); };
  assert.equal(instance.print(), false);
  assert.equal(instance.state, 'error');
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /打印接口失败/);
  instance.close();
  assert.equal(env.timers.size, 0);
});

test('onError 中关闭预览后维持关闭状态，不会被错误态重新覆盖', t => {
  const env = fixture(t);
  let closed = 0;
  let instance;
  instance = env.start({ onError: () => instance.close(), onClose: () => closed++ });
  env.frames[0].fire('error');
  assert.equal(instance.state, 'closed');
  assert.equal(closed, 1);
  assert.equal(env.timers.size, 0);
  assert.equal(instance.print(), false);
});

test('连续调整仅加载最后一轮配置，主动重试不会再触发遗留 debounce', async t => {
  const env = fixture(t);
  const instance = env.start();
  const frame = env.frames[0];
  frame.fire('load');
  await flush();
  instance.updateLayout({ margin: 16 });
  instance.updateLayout({ margin: 20 });
  instance.updateLayout({ fontSize: 18 });
  assert.equal(env.htmlCalls.length, 1);
  env.previews[0].options.onRetry();
  assert.equal(env.htmlCalls.length, 2);
  assert.equal(env.htmlCalls.at(-1).margin, 20);
  assert.equal(env.htmlCalls.at(-1).fontSize, 18);
  assert.equal(Array.from(env.timers.values()).filter(timer => timer.delay === 180).length, 0);
  frame.fire('load');
  await flush();
  assert.equal(instance.state, 'ready');
  assert.equal(env.frames.length, 1);
});

test('取消全部打印列显示错误并禁止打印，不会回退为原始表格内容', async t => {
  const env = fixture(t, { buildHtml: options => options.columnIndexes?.length ? '<table>已选择列</table>' : undefined });
  const errors = [];
  const instance = env.start({ onError: error => errors.push(error) });
  const frame = env.frames[0];
  frame.fire('load');
  await flush();
  const previousHtml = frame.srcdoc;
  env.previews[0].options.onChange({ columnIndexes: [] });
  env.runTimers();
  assert.equal(instance.state, 'error');
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /至少选择一列/);
  assert.equal(frame.srcdoc, previousHtml);
  assert.equal(instance.print(), false);
  assert.equal(frame.contentWindow.printCalls, 0);
});

test('并发预览独立保持加载态，关闭一个不会影响另一个的确认打印', async t => {
  const env = fixture(t);
  let ready = 0;
  const first = env.start({ onReady: () => ready++ });
  const second = env.start({ onReady: () => ready++ });
  env.frames[0].fire('load');
  await flush();
  assert.equal(first.state, 'ready');
  assert.equal(second.state, 'loading');
  assert.equal(ready, 1);
  env.previews[0].options.onClose();
  env.frames[1].fire('load');
  await flush();
  assert.equal(first.state, 'closed');
  assert.equal(second.state, 'ready');
  assert.equal(ready, 2);
  env.previews[1].options.onPrint();
  assert.equal(env.frames[0].contentWindow.printCalls, 0);
  assert.equal(env.frames[1].contentWindow.printCalls, 1);
});

test('通用 DOM 预览保留输入框当前值、清理根节点事件并使用独立快照', t => {
  const env = fixture(t, {
    columns: [], buildHtml: () => undefined, sourceTag: 'input',
    setupSource(source) {
      source.type = 'text';
      source.value = '实时" <填写>';
      source.setAttribute('value', '旧值');
      source.setAttribute('onclick', '不应进入预览');
    },
  });
  const instance = env.start();
  const frame = env.frames[0];
  assert.match(frame.srcdoc, /value="实时&quot; &lt;填写&gt;"/);
  assert.doesNotMatch(frame.srcdoc, /onclick|不应进入预览|value="旧值"/);
  assert.equal(env.source.getAttribute('onclick'), '不应进入预览');
  env.source.value = '预览打开后的修改';
  instance.updateLayout({ fontSize: 16 });
  env.runTimers();
  assert.match(frame.srcdoc, /value="实时&quot; &lt;填写&gt;"/);
  assert.doesNotMatch(frame.srcdoc, /预览打开后的修改/);
});

test('通用 DOM 预览按当前 checked 状态写入或移除勾选属性', t => {
  for (const checked of [false, true]) {
    const env = fixture(t, {
      columns: [], buildHtml: () => undefined, sourceTag: 'input',
      setupSource(source) {
        source.type = 'checkbox'; source.value = 'on'; source.checked = checked;
        if (!checked) source.setAttribute('checked', '');
      },
    });
    env.start();
    assert.equal(/ checked=""/.test(env.frames[0].srcdoc), checked);
  }
});

test('通用 DOM 预览保留 textarea 当前内容和 select 当前选项', t => {
  const textarea = fixture(t, {
    columns: [], buildHtml: () => undefined, sourceTag: 'textarea',
    setupSource(source) { source.textContent = '旧内容'; source.value = '第一行\n第二行'; },
  });
  textarea.start();
  assert.match(textarea.frames[0].srcdoc, /<textarea>第一行\n第二行<\/textarea>/);
  assert.doesNotMatch(textarea.frames[0].srcdoc, /旧内容/);
  const select = fixture(t, {
    columns: [], buildHtml: () => undefined, sourceTag: 'select',
    setupSource(source) {
      const first = eventNode('option'); first.textContent = '当前选项'; first.selected = true;
      const second = eventNode('option'); second.textContent = '旧选项'; second.selected = false;
      second.setAttribute('selected', '');
      source.appendChild(first); source.appendChild(second);
    },
  });
  select.start();
  assert.match(select.frames[0].srcdoc, /<option selected="">当前选项<\/option>/);
  assert.match(select.frames[0].srcdoc, /<option>旧选项<\/option>/);
});

function headingFixture(t) {
  return fixture(t, {
    columns: [], buildHtml: () => undefined,
    setupSource(source) {
      const heading = eventNode('h2'); heading.textContent = '一、工作范围';
      const paragraph = eventNode('p'); paragraph.textContent = '正文内容';
      source.appendChild(heading); source.appendChild(paragraph);
    },
  });
}

test('通用 DOM 显式打印标题不会删除正文中的首个分节标题', t => {
  const env = headingFixture(t);
  env.start({ title: '审批单' });
  assert.match(env.frames[0].srcdoc, /<h1 class="avue-print__title">审批单<\/h1>/);
  assert.match(env.frames[0].srcdoc, /<h2>一、工作范围<\/h2>/);
  assert.match(env.frames[0].srcdoc, /<p>正文内容<\/p>/);
});

test('通用 DOM 自动提取标题时仅去重相同标题，隐藏或修改打印标题均保留正文标题', t => {
  const env = headingFixture(t);
  const instance = env.start();
  const frame = env.frames[0];
  assert.match(frame.srcdoc, /<h1 class="avue-print__title">一、工作范围<\/h1>/);
  assert.doesNotMatch(frame.srcdoc, /<h2>一、工作范围<\/h2>/);
  instance.updateLayout({ showTitle: false });
  env.runTimers();
  assert.doesNotMatch(frame.srcdoc, /<h1 class="avue-print__title">/);
  assert.match(frame.srcdoc, /<h2>一、工作范围<\/h2>/);
  instance.updateLayout({ showTitle: true, title: '调整后的标题' });
  env.runTimers();
  assert.match(frame.srcdoc, /<h1 class="avue-print__title">调整后的标题<\/h1>/);
  assert.match(frame.srcdoc, /<h2>一、工作范围<\/h2>/);
});

test('通用 DOM 根图片和子图片的 lazy 属性统一转为 eager，调整不会改变源图片', t => {
  for (const rootImage of [false, true]) {
    const env = fixture(t, {
      columns: [], buildHtml: () => undefined, sourceTag: rootImage ? 'img' : 'div',
      setupSource(source) {
        const image = rootImage ? source : source.appendChild(eventNode('img'));
        image.setAttribute('loading', 'lazy');
        image.setAttribute('src', '/image.png');
      },
    });
    env.start();
    assert.match(env.frames[0].srcdoc, /<img loading="eager" src="\/image.png">/);
    assert.doesNotMatch(env.frames[0].srcdoc, /loading="lazy"/);
    const original = rootImage ? env.source : env.source.children[0];
    assert.equal(original.getAttribute('loading'), 'lazy');
  }
});

test('资源等待会主动唤醒原生 lazy 图片，加载完成后正常进入 ready', async t => {
  const image = Object.assign(eventNode('img'), { complete: false });
  let loading = 'lazy';
  Object.defineProperty(image, 'loading', {
    get: () => loading,
    set(value) {
      loading = value;
      if (value === 'eager') queueMicrotask(() => { image.complete = true; image.fire('load'); });
    },
  });
  const env = fixture(t, { images: [image] });
  const instance = env.start();
  env.frames[0].fire('load');
  await flush();
  assert.equal(image.loading, 'eager');
  assert.equal(instance.state, 'ready');
  assert.equal(env.timers.size, 0);
});
