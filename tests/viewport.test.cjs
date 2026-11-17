const test = require('node:test');
const assert = require('node:assert/strict');
const { createSourceLoader, uiComponentMock } = require('./helpers/source-loader.cjs');
const { renderer, node, flush, vue } = require('./helpers/vue-renderer.cjs');

function environment() {
  const listeners = new Set();
  const observers = [];
  const document = { body: { clientWidth: 1440 }, documentElement: { clientHeight: 900, clientWidth: 1440 } };
  const window = {
    addEventListener(type, callback) { if (type === 'resize') listeners.add(callback); },
    removeEventListener(type, callback) { if (type === 'resize') listeners.delete(callback); },
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    },
  };
  const loader = createSourceLoader({ resolveMock: uiComponentMock, globals: { document, window } });
  const component = loader.component('packages/element-plus/form/index.vue');
  component.render = function () { return vue.h({ methods: { clearValidate() {} }, render: () => vue.h('form') }, { ref: 'form' }); };
  return {
    document, listeners, observers,
    async mount() {
      const reference = vue.ref();
      const errors = [];
      const app = renderer.createApp({ render: () => vue.h(component, { ref: reference, option: { column: [] }, modelValue: {} }) });
      Object.assign(app.config.globalProperties, loader('src/utils/util.ts'), loader('src/utils/validate.ts'), { $AVUE: { optionValidate: false, formOption: {} } });
      app.config.errorHandler = error => errors.push(error);
      app.config.warnHandler = () => {};
      app.mount(node('root')); await flush();
      return { vm: reference.value, errors, async unmount() { app.unmount(); await flush(); } };
    },
    async resize(width, observer = false) {
      document.body.clientWidth = width;
      document.documentElement.clientWidth = width;
      if (observer) observers.filter(item => !item.disconnected).forEach(item => item.callback());
      else [...listeners].forEach(callback => callback());
      await flush();
    },
  };
}

test('Form responds to viewport changes after mount, including the mobile boundary', async t => {
  const browser = environment();
  const form = await browser.mount(); t.after(() => form.unmount());
  assert.equal(form.vm.isMobile, false);
  await browser.resize(768); assert.equal(form.vm.isMobile, true);
  await browser.resize(769); assert.equal(form.vm.isMobile, false);
  await browser.resize(375, true); assert.equal(form.vm.isMobile, true);
  assert.deepEqual(form.errors, []);
});

test('multiple forms share viewport observation and release it after the last unmount', async () => {
  const browser = environment();
  const first = await browser.mount(), second = await browser.mount();
  assert.equal(browser.listeners.size, 1);
  assert.equal(browser.observers.length, 1);
  await first.unmount();
  assert.equal(browser.listeners.size, 1);
  await browser.resize(375); assert.equal(second.vm.isMobile, true);
  await second.unmount();
  assert.equal(browser.listeners.size, 0);
  assert.equal(browser.observers[0].disconnected, true);
  const third = await browser.mount();
  assert.equal(third.vm.isMobile, true);
  assert.equal(browser.listeners.size, 1);
  await third.unmount();
  assert.equal(browser.listeners.size, 0);
});
