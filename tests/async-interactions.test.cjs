const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');
const { renderer, hostNode, vue, flush } = require('./helpers/vue-renderer.cjs');

const mocks = {
  'core/create': value => value,
  'core/locale': {},
  'core/packages': { logs() {} },
  'common/common/props': () => ({}),
  'common/common/event': () => ({}),
};

function loginFixture(t, hasListener = true) {
  const intervals = new Map();
  let nextId = 0;
  t.mock.method(global, 'setInterval', callback => {
    intervals.set(++nextId, callback);
    return nextId;
  });
  t.mock.method(global, 'clearInterval', id => intervals.delete(id));
  const component = createSourceLoader({ mocks }).component('packages/element-plus/login/index.vue');
  const sends = [];
  const context = {
    ...component.data(), ...component.methods,
    disabled: false, loading: false, option: { time: 60, sendTimeout: 1000 }, time: 60,
    $: { vnode: { props: hasListener ? { onSend() {} } : {} } },
    $nextTick: callback => Promise.resolve().then(callback),
    $emit(name, ...args) { if (name === 'send' && hasListener) sends.push(args); },
  };
  Object.defineProperty(context, 'sendDisabled', { get: () => component.computed.sendDisabled.call(context) });
  t.after(() => component.beforeUnmount.call(context));
  return { component, context, sends, intervals };
}

test('login holds the send lock until async completion and only starts one countdown', async t => {
  const { context, sends, intervals } = loginFixture(t);
  context.onSend();
  await Promise.resolve();
  context.onSend();
  assert.equal(sends.length, 1);
  assert.equal(context.sending, true);
  sends[0][0]();
  sends[0][0]();
  assert.equal(context.sending, false);
  assert.equal(intervals.size, 1);
  assert.equal(context.nowtime, 60);
});

test('login failure unlocks sending and stale success cannot affect the next attempt', t => {
  const { context, sends, intervals } = loginFixture(t);
  context.onSend();
  assert.equal(typeof sends[0][2], 'function');
  sends[0][2]();
  assert.equal(context.sending, false);
  context.onSend();
  sends[0][0]();
  assert.equal(intervals.size, 0);
  assert.equal(context.sending, true);
  sends[1][0]();
  assert.equal(intervals.size, 1);
});

test('login ignores callbacks after unmount and does not lock without a send listener', t => {
  const { component, context, sends, intervals } = loginFixture(t);
  context.onSend();
  component.beforeUnmount.call(context);
  sends[0][0]();
  assert.equal(intervals.size, 0);
  const noListener = loginFixture(t, false);
  noListener.context.onSend();
  assert.equal(noListener.context.sending, false);
});

test('login timeout releases the pending send and invalidates late completion', async t => {
  const { context, sends, intervals } = loginFixture(t);
  context.option.sendTimeout = 5;
  context.onSend();
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(context.sending, false);
  sends[0][0]();
  assert.equal(intervals.size, 0);
});

test('login accepts a once-only send listener and does not lock after it is consumed', t => {
  const { context, sends } = loginFixture(t);
  context.$.vnode.props = { onSendOnce() {} };
  context.onSend();
  assert.equal(sends.length, 1);
  sends[0][2]();
  context.$.emitted = { onSend: true };
  context.onSend();
  assert.equal(sends.length, 1);
  assert.equal(context.sending, false);
});

test('a mounted Vue login honors @send.once and releases a failed request', async t => {
  const component = createSourceLoader({ mocks }).component('packages/element-plus/login/index.vue');
  component.render = () => null;
  const instance = vue.ref();
  const sends = [];
  const app = renderer.createApp({ render: () => vue.h(component, {
    ref: instance, onSendOnce: (...args) => sends.push(args),
  }) });
  app.mount(hostNode('root'));
  t.after(() => app.unmount());
  instance.value.onSend();
  await flush();
  assert.equal(sends.length, 1);
  sends[0][2]();
  instance.value.onSend();
  await flush();
  assert.equal(sends.length, 1);
  assert.equal(instance.value.sending, false);
});

function mapFixture() {
  const callbacks = [];
  const markerContents = [];
  const document = { createElement: () => ({ style: {}, appendChild() {} }) };
  const window = { AMap: { Geocoder: class { getAddress(coords, callback) { callbacks.push(callback); } } } };
  const component = createSourceLoader({ mocks, globals: { document, window } }).component('packages/element-plus/input-map/index.vue');
  const context = {
    ...component.data(), ...component.methods,
    box: true, map: {}, marker: { setContent: content => markerContents.push(content), setMap() {} },
    validatenull: value => value == null || (Array.isArray(value) && !value.length),
    handleChange() {}, $nextTick: callback => Promise.resolve().then(callback),
  };
  const resolve = (index, address) => {
    const result = { info: 'OK', regeocode: { formattedAddress: address } };
    callbacks[index]('complete', result);
    return result;
  };
  return { context, component, resolve, markerContents };
}

test('map only applies the newest address response without mutating SDK data', () => {
  const { context, resolve } = mapFixture();
  context.getAddress(1, 1);
  context.getAddress(2, 2);
  const result = resolve(1, 'new');
  resolve(0, 'old');
  assert.equal(context.poi.formattedAddress, 'new');
  assert.equal(context.poi.longitude, 2);
  assert.deepEqual(result.regeocode, { formattedAddress: 'new' });
});

test('map ignores address results after clear, close and unmount', () => {
  for (const action of ['clear', 'handleClose', 'unmount']) {
    const { component, context, resolve } = mapFixture();
    context.getAddress(1, 1);
    if (action === 'unmount') component.beforeUnmount.call(context);
    else context[action]();
    assert.doesNotThrow(() => resolve(0, 'old'));
    assert.notEqual(context.poi.formattedAddress, 'old');
  }
});

test('map handles a consumer clearing the marker in mapChange', () => {
  const { context, resolve } = mapFixture();
  context.mapChange = () => context.clear();
  context.getAddress(1, 1);
  assert.doesNotThrow(() => resolve(0, 'ignored'));
  assert.deepEqual(context.poi, {});
});

test('map reopening cancels an older clear-button close timer', async () => {
  const { context } = mapFixture();
  context.$refs = { main: { blur() {} } };
  context.handleClear();
  context.handleShow();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(context.box, true);
});
