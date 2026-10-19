const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');
const { deferred, flush, renderer, hostNode, vue } = require('./helpers/vue-renderer.cjs');

function fixture(options = {}) {
  const load = createSourceLoader({ globals: { window: options.window || {} }, mocks: {
    'common/common/props': { __esModule: true, default: () => ({}) },
    'common/common/event': { __esModule: true, default: () => ({}) },
    'core/locale': { __esModule: true, default: {} },
    'plugin/watermark/': { detailImg: options.detailImg },
    'plugin/qiniu/': { getToken: () => 'test-token' },
    'plugin/ali/': { getClient: () => options.client },
  } });
  const component = load.component('packages/element-plus/upload/index.vue');
  const errors = [];
  const requests = [];
  const vm = {
    text: [], paramsList: [], headers: {}, data: {}, column: {}, canvasOption: {}, cropperOption: {},
    fileName: 'file', urlKey: 'url', nameKey: 'name', homeUrl: '', isObject: false,
    validatenull: load('src/utils/validate.ts').validatenull,
    uploadError: error => errors.push(error),
    $axios: config => { const pending = deferred(); requests.push({ ...pending, config }); return pending.promise; },
    ...options.state,
  };
  Object.entries(component.methods).forEach(([name, method]) => { vm[name] = method.bind(vm); });
  Object.assign(vm, component.data.call(vm));
  const add = name => {
    const raw = new File(['file'], name);
    const state = { raw, uid: name, name, status: 'ready' };
    vm.uploadCacheList.push(state);
    vm.httpUpload({ file: raw });
    return state;
  };
  return { vm, component, errors, requests, add };
}

test('removing an uploading wrapper only removes its own file; unknown files leave siblings intact', () => {
  const { vm, add } = fixture();
  const a = add('a.txt');
  const b = add('b.txt');
  vm.handleRemove(a);
  assert.deepEqual(vm.uploadList.map(file => file.name), ['b.txt']);
  vm.handleRemove({ raw: new File(['x'], 'unknown.txt'), status: 'ready', uid: 'unknown' });
  assert.equal(vm.uploadList[0], b);
});

test('canceled ordinary uploads ignore late success or failure while concurrent siblings complete', async () => {
  const { vm, add, requests, errors } = fixture();
  const a = add('a.txt');
  add('b.txt');
  vm.handleRemove(a);
  requests[0].resolve({ data: { url: '/a.txt' } });
  requests[1].resolve({ data: { url: '/b.txt' } });
  await flush();
  assert.deepEqual(vm.text, ['/b.txt']);
  assert.equal(vm.uploadList.length, 0);
  const c = add('c.txt');
  vm.handleRemove(c);
  requests[2].reject(new Error('late failure'));
  await flush();
  assert.deepEqual(errors, []);
});

test('canceling a pending uploadBefore prevents a delayed or duplicate callback from starting requests', () => {
  const callbacks = [];
  const { vm, add, requests } = fixture({ state: { uploadBefore: (_file, done) => callbacks.push(done) } });
  const a = add('a.txt');
  vm.handleRemove(a);
  callbacks[0]();
  callbacks[0]();
  assert.equal(requests.length, 0);
  add('b.txt');
  callbacks[1]();
  callbacks[1]();
  assert.equal(requests.length, 1);
});

test('concurrent uploadAfter callbacks keep their own response and settle once', async () => {
  const callbacks = [];
  const { vm, add, requests, errors } = fixture({ state: { uploadAfter: (res, show, hide) => callbacks.push({ res, show, hide }) } });
  add('a.txt');
  add('b.txt');
  requests[0].resolve({ data: { url: '/a.txt' } });
  requests[1].resolve({ data: { url: '/b.txt' } });
  await flush();
  callbacks[0].show();
  callbacks[0].show();
  callbacks[0].hide(new Error('duplicate failure'));
  callbacks[1].show();
  assert.deepEqual(vm.text, ['/a.txt', '/b.txt']);
  assert.deepEqual(errors, []);
});

test('cancel and unmount invalidate pending uploadAfter success and failure callbacks', async () => {
  const callbacks = [];
  const { vm, component, add, requests, errors } = fixture({ state: { uploadAfter: (_res, show, hide) => callbacks.push({ show, hide }) } });
  const a = add('a.txt');
  add('b.txt');
  requests[0].resolve({ data: { url: '/a.txt' } });
  requests[1].resolve({ data: { url: '/b.txt' } });
  await flush();
  vm.handleRemove(a);
  component.beforeUnmount?.call(vm);
  callbacks.forEach(({ show, hide }) => { show(); hide(new Error('late')); });
  assert.deepEqual(vm.text, []);
  assert.deepEqual(errors, []);
});

test('custom callback requests abort once and ignore late or duplicate callbacks', async () => {
  const calls = [];
  let aborts = 0;
  const { vm, component } = fixture({ state: { httpRequest(config) { calls.push(config); return { abort: () => { aborts += 1; } }; } } });
  const raw = new File(['file'], 'custom.txt');
  const wrapper = { raw, uid: 'custom', status: 'ready' };
  vm.uploadCacheList.push(wrapper);
  let successes = 0;
  let failures = 0;
  vm.httpUpload({ file: raw, onSuccess: () => { successes += 1; }, onError: () => { failures += 1; } });
  vm.handleRemove(wrapper);
  component.beforeUnmount?.call(vm);
  calls[0].onSuccess({ url: '/custom.txt' });
  calls[0].onError(new Error('late'));
  await flush();
  assert.equal(aborts, 1);
  assert.equal(successes, 0);
  assert.equal(failures, 0);
});

test('custom Promise requests keep callback compatibility without double completion', async () => {
  const pending = deferred();
  let config;
  let successes = 0;
  const { vm } = fixture({ state: { httpRequest(value) { config = value; return pending.promise; } } });
  vm.httpUpload({ file: new File(['file'], 'custom.txt'), onSuccess: () => { successes += 1; } });
  config.onSuccess({ url: '/custom.txt' });
  pending.resolve({ url: '/custom.txt' });
  await flush();
  assert.equal(successes, 1);
});

test('Ali OSS and Qiniu results are ignored after cancellation and a supported client cancel is called', async () => {
  const pending = deferred();
  let cancellations = 0;
  const ali = fixture({ window: { OSS: {} }, client: { put: () => pending.promise, cancel: () => { cancellations += 1; } },
    state: { oss: 'ali', isAliOss: true, ali: {} } });
  const a = ali.add('a.txt');
  ali.vm.handleRemove(a);
  pending.resolve({ url: '/ali.txt' });
  const qiniu = fixture({ window: { CryptoJS: {} }, state: { oss: 'qiniu', isQiniuOss: true,
    qiniu: { url: '/', bucket: '/upload', deadline: 1 } } });
  const q = qiniu.add('q.txt');
  qiniu.vm.handleRemove(q);
  qiniu.requests[0].resolve({ data: { key: 'qiniu.txt' } });
  await flush();
  assert.equal(cancellations, 1);
  assert.deepEqual(ali.vm.text, []);
  assert.deepEqual(qiniu.vm.text, []);
});

test('upload progress timers stop on cancellation and completion and stale progress cannot restart them', async t => {
  const timers = new Set();
  t.mock.method(global, 'setInterval', callback => { timers.add(callback); return callback; });
  t.mock.method(global, 'clearInterval', id => timers.delete(id));
  const { vm, add, requests } = fixture();
  const a = add('a.txt');
  requests[0].config.onUploadProgress({ loaded: 80, total: 100 });
  assert.equal(timers.size, 1);
  vm.handleRemove(a);
  assert.equal(timers.size, 0);
  requests[0].config.onUploadProgress({ loaded: 90, total: 100 });
  assert.equal(timers.size, 0);
  add('b.txt');
  requests[1].config.onUploadProgress({ loaded: 80, total: 100 });
  requests[1].resolve({ data: { url: '/b.txt' } });
  await flush();
  assert.equal(timers.size, 0);
});

test('ordinary requests support CancelToken cancellation and canceled custom Promises stay silent', async () => {
  let cancels = 0;
  const pending = deferred();
  const axios = () => pending.promise;
  axios.CancelToken = { source: () => ({ token: 'token', cancel: () => { cancels += 1; } }) };
  const normal = fixture({ state: { $axios: axios } });
  const a = normal.add('a.txt');
  normal.vm.handleRemove(a);
  normal.vm.handleRemove(a);
  assert.equal(cancels, 1);
  pending.resolve({ data: { url: '/a.txt' } });
  let successes = 0;
  let errors = 0;
  const customPending = deferred();
  const custom = fixture({ state: { httpRequest: () => customPending.promise } });
  const raw = new File(['file'], 'custom.txt');
  custom.vm.httpUpload({ file: raw, onSuccess: () => { successes += 1; }, onError: () => { errors += 1; } });
  custom.vm.handleRemove({ raw, status: 'uploading' });
  customPending.reject(new Error('late'));
  await flush();
  assert.deepEqual(normal.vm.text, []);
  assert.equal(successes, 0);
  assert.equal(errors, 0);
});

test('synchronous custom success finishes once without aborting an already completed request', () => {
  let aborts = 0;
  let successes = 0;
  const { vm } = fixture({ state: { httpRequest(config) {
    config.onSuccess({ url: '/sync.txt' });
    config.onSuccess({ url: '/sync.txt' });
    return { abort: () => { aborts += 1; } };
  } } });
  vm.httpUpload({ file: new File(['file'], 'sync.txt'), onSuccess: () => { successes += 1; } });
  assert.equal(successes, 1);
  assert.equal(aborts, 0);
});

test('COS upload callbacks keep normal success and cancel tasks before accepting late callbacks', async () => {
  const callbacks = [];
  const canceledTasks = [];
  class COS {
    uploadFile(config, callback) { callbacks.push(callback); config.onTaskReady(`task${callbacks.length}`); }
    cancelTask(id) { canceledTasks.push(id); }
  }
  const { vm, add } = fixture({ window: { COS, location: { protocol: 'https:' } }, state: {
    oss: 'cos', isCosOss: true, cos: {},
  } });
  const a = add('a.txt');
  add('b.txt');
  vm.handleRemove(a);
  callbacks[0](null, { ETag: 'a', Location: 'files/a.txt' });
  callbacks[0](new Error('late'));
  callbacks[1](null, { ETag: 'b', Location: 'files/b.txt' });
  callbacks[1](null, { ETag: 'b', Location: 'files/b.txt' });
  await flush();
  assert.deepEqual(canceledTasks, ['task1']);
  assert.deepEqual(vm.text, ['https://files/b.txt']);
});

test('Ali and Qiniu successful uploads preserve their existing response URL contracts', async () => {
  const ali = fixture({ window: { OSS: {} }, client: { put: async () => ({ url: '/ali.txt' }) },
    state: { oss: 'ali', isAliOss: true, ali: {} } });
  ali.add('ali.txt');
  const qiniu = fixture({ window: { CryptoJS: {} }, state: { oss: 'qiniu', isQiniuOss: true,
    qiniu: { url: 'https://files/', bucket: '/upload', deadline: 1 } } });
  qiniu.add('qiniu.txt');
  qiniu.requests[0].resolve({ data: { key: 'qiniu.txt' } });
  await flush();
  assert.deepEqual(ali.vm.text, ['/ali.txt']);
  assert.deepEqual(qiniu.vm.text, ['https://files/qiniu.txt']);
});

test('a mounted Upload invalidates real Vue lifecycle requests before late completion', async () => {
  const { component } = fixture();
  const pending = deferred();
  const reference = vue.ref();
  const app = renderer.createApp({ render: () => vue.h({ ...component,
    data() { return { ...component.data.call(this), text: [] }; }, render: () => null,
  }, { ref: reference }) });
  Object.assign(app.config.globalProperties, { $axios: () => pending.promise, propsHttp: {}, urlKey: 'url',
    validatenull: value => value == null || value === '' || (typeof value === 'object' && !Object.keys(value).length) });
  app.mount(hostNode('root'));
  const vm = reference.value;
  const raw = new File(['file'], 'mounted.txt');
  vm.uploadCacheList.push({ raw, uid: 'mounted', status: 'ready' });
  vm.httpUpload({ file: raw });
  app.unmount();
  pending.resolve({ data: { url: '/late.txt' } });
  await flush();
  assert.deepEqual(vm.text, []);
  assert.equal(vm.uploadTasks.length, 0);
});
