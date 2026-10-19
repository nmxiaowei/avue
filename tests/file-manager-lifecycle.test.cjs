const assert = require('node:assert/strict');
const test = require('node:test');
const { createSourceLoader } = require('./helpers/source-loader.cjs');
const { renderer, hostNode, vue, deferred, flush } = require('./helpers/vue-renderer.cjs');

function mount(t, props = {}) {
  const component = createSourceLoader().component('packages/element-plus/file-manager/index.vue');
  component.render = () => null;
  const reference = vue.ref();
  const events = [];
  const app = renderer.createApp({ render: () => vue.h(component, { ...props, ref: reference,
    'onUpdate:modelValue': value => events.push(['update', value]),
    onChange: value => events.push(['change', value]),
    onError: error => events.push(['error', error]),
  }) });
  app.mount(hostNode('root'));
  let unmounted = false;
  const unmount = () => { if (!unmounted) { unmounted = true; app.unmount(); } };
  t.after(unmount);
  return { vm: reference.value, events, unmount };
}

function mountParent(t, props = {}, initial = []) {
  const component = createSourceLoader().component('packages/element-plus/file-manager/index.vue');
  component.render = () => null;
  const reference = vue.ref();
  const model = vue.ref(initial);
  const events = [];
  const app = renderer.createApp({ render: () => vue.h(component, { ...props, ref: reference, modelValue: model.value,
    'onUpdate:modelValue': value => { events.push(['update', value]); model.value = value; },
    onChange: value => events.push(['change', value]),
    onError: error => events.push(['error', error]),
  }) });
  app.mount(hostNode('root'));
  t.after(() => app.unmount());
  return { vm: reference.value, model, events };
}

test('a resolved old text body cannot overwrite a new inline preview, non-text selection or empty selection', async t => {
  for (const next of [{ name: 'new.txt', content: 'new content' }, { name: 'image.png' }, null]) {
    const body = deferred();
    t.mock.method(global, 'fetch', async () => ({ ok: true, text: () => body.promise }));
    const { vm } = mount(t);
    const reading = vm.loadTextContent({ name: 'old.txt', url: '/old.txt' });
    await Promise.resolve();
    body.resolve('old content');
    await vm.loadTextContent(next);
    await reading;
    assert.equal(vm.textContent, next?.content || '');
    assert.equal(vm.textLoading, false);
  }
});

test('new remote preview wins over older success and failure and only the current request controls loading', async t => {
  const reads = [];
  t.mock.method(global, 'fetch', (_url, config) => { const pending = deferred(); reads.push({ ...pending, config }); return pending.promise; });
  const { vm, events } = mount(t);
  const old = vm.loadTextContent({ name: 'old.txt', url: '/old.txt' });
  const current = vm.loadTextContent({ name: 'new.txt', url: '/new.txt' });
  reads[0].reject(new Error('old failure'));
  await old;
  assert.equal(vm.textLoading, true);
  reads[1].resolve({ ok: true, text: async () => 'new content' });
  await current;
  assert.equal(vm.textContent, 'new content');
  assert.equal(vm.textLoading, false);
  assert.equal(events.length, 0);
});

test('unmount invalidates already resolved text callbacks', async t => {
  const body = deferred();
  t.mock.method(global, 'fetch', async () => ({ ok: true, text: () => body.promise }));
  const { vm, unmount } = mount(t);
  const reading = vm.loadTextContent({ name: 'old.txt', url: '/old.txt' });
  await Promise.resolve();
  body.resolve('late content');
  unmount();
  await reading;
  assert.equal(vm.textContent, '');
});

test('unmount aborts supported uploads and prevents late success or failure from changing entries', async t => {
  for (const failure of [false, true]) {
    const pending = deferred();
    let aborts = 0;
    pending.promise.abort = () => { aborts += 1; };
    const { vm, unmount } = mount(t, { uploadRequest: () => pending.promise });
    const adding = vm.addFile(new File(['data'], 'file.bin'));
    const before = { ...vm.localFiles[0] };
    unmount();
    if (failure) pending.reject(new Error('late upload failure'));
    else pending.resolve({ url: '/late.bin' });
    await adding;
    assert.equal(aborts, 1);
    assert.equal(vm.localFiles[0].url, before.url);
    assert.equal(vm.localFiles[0].status, 'uploading');
    assert.equal(vm.localFiles[0].errorMessage, undefined);
  }
});

test('removing an uploading file aborts only its task and concurrent siblings still complete', async t => {
  const requests = [];
  const { vm, events } = mount(t, { uploadRequest: () => {
    const pending = deferred();
    pending.aborts = 0;
    pending.promise.abort = () => { pending.aborts += 1; };
    requests.push(pending);
    return pending.promise;
  } });
  const a = vm.addFile(new File(['a'], 'a.bin'));
  const b = vm.addFile(new File(['b'], 'b.bin'));
  vm.selectedFileId = vm.localFiles[0].id;
  vm.removeSelectedFile();
  requests[0].reject(new Error('removed failure'));
  requests[1].resolve({ url: '/b.bin' });
  await Promise.all([a, b]);
  assert.equal(requests[0].aborts, 1);
  assert.equal(requests[1].aborts, 0);
  assert.deepEqual(vm.localFiles.map(file => [file.name, file.url, file.status]), [['b.bin', '/b.bin', 'success']]);
  assert.equal(events.some(([name]) => name === 'error'), false);
});

test('external replacement of an uploading entry with the same id invalidates its old response', async t => {
  const pending = deferred();
  const { vm } = mount(t, { uploadRequest: () => pending.promise });
  const adding = vm.addFile(new File(['a'], 'a.bin'));
  const id = vm.localFiles[0].id;
  vm.syncFiles([{ id, name: 'replacement.bin', url: '/replacement.bin' }]);
  pending.resolve({ url: '/stale.bin' });
  await adding;
  assert.equal(vm.localFiles[0].url, '/replacement.bin');
});

test('unmount stops remaining native multi-file selections from starting uploads', async t => {
  const pending = deferred();
  let requests = 0;
  const { vm, unmount } = mount(t, { uploadRequest: () => { requests += 1; return pending.promise; } });
  const adding = vm.handleNativeFileChange({ target: { files: [new File(['a'], 'a.bin'), new File(['b'], 'b.bin')], value: 'file' } });
  unmount();
  pending.resolve({ url: '/late.bin' });
  await adding;
  assert.equal(requests, 1);
  assert.equal(vm.localFiles.length, 1);
});

test('current upload and text failures remain visible and release loading', async t => {
  t.mock.method(global, 'fetch', async () => { throw new Error('read failed'); });
  const { vm, events } = mount(t, { uploadRequest: async () => { throw new Error('upload failed'); } });
  await vm.loadTextContent({ name: 'file.txt', url: '/file.txt' });
  assert.equal(vm.textError, 'read failed');
  assert.equal(vm.textLoading, false);
  await vm.addFile(new File(['file'], 'file.bin'));
  assert.equal(vm.localFiles[0].status, 'error');
  assert.equal(vm.localFiles[0].errorMessage, 'upload failed');
  assert.equal(events.filter(([name]) => name === 'error').length, 2);
});

test('real parent same-tick replacement or removal wins over already settled upload success and failure', async t => {
  for (const failure of [false, true]) {
    for (const remove of [false, true]) {
      const pending = deferred();
      const { vm, model, events } = mountParent(t, { uploadRequest: () => pending.promise });
      const adding = vm.addFile(new File(['file'], 'old.bin'));
      await flush();
      const id = vm.localFiles[0].id;
      const replacement = remove ? [] : [{ id, name: 'parent.bin', url: '/parent.bin' }];
      const before = events.length;
      if (failure) pending.reject(new Error('stale failure'));
      else pending.resolve({ url: '/stale.bin' });
      model.value = replacement;
      await adding;
      await flush();
      assert.deepEqual(model.value, replacement, `${failure ? 'failure' : 'success'} ${remove ? 'remove' : 'replace'}`);
      assert.deepEqual(vm.localFiles.map(file => file.url), remove ? [] : ['/parent.bin']);
      assert.equal(events.length, before, 'stale upload must not emit before the parent update flushes');
    }
  }
});

test('real parent inline replacement and local selection prevent same-tick old text writes and errors', async t => {
  for (const failure of [false, true]) {
    for (const replace of [false, true]) {
      const body = deferred();
      t.mock.method(global, 'fetch', async () => ({ ok: true, text: () => body.promise }));
      const remote = { id: 'remote', name: 'remote.txt', url: '/remote.txt' };
      const inline = { id: 'inline', name: 'inline.txt', content: 'new inline' };
      const { vm, model, events } = mountParent(t, {}, [remote, inline]);
      vm.selectedFileId = remote.id;
      await flush();
      const writes = [];
      const stop = vue.watch(() => vm.textContent, value => writes.push(value), { flush: 'sync' });
      t.after(stop);
      if (failure) body.reject(new Error('stale text failure'));
      else body.resolve('stale remote text');
      if (replace) model.value = [{ ...remote, content: 'new inline' }, inline];
      else vm.selectFile(vm.localFiles.find(file => file.id === inline.id));
      await flush();
      assert.equal(vm.textContent, 'new inline');
      assert.equal(writes.includes('stale remote text'), false, 'old response must not write before the selection watcher flushes');
      assert.equal(events.some(([name]) => name === 'error'), false);
      assert.equal(vm.textLoading, false);
    }
  }
});
