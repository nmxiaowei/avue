const assert = require('node:assert/strict');
const test = require('node:test');
const { mountForm, flush, deferred } = require('./helpers/form-source.cjs');

function networkFor() {
  const requests = [];
  return {
    requests,
    axios(config) {
      const pending = deferred();
      requests.push({ ...config, ...pending });
      return pending.promise;
    },
    get(url, index = 0) {
      const result = requests.filter(request => request.url === url)[index];
      assert.ok(result, `Missing dictionary request for ${url} at ${index}`);
      return result;
    },
  };
}

function columns(third = false, child = {}) {
  return [
    { prop: 'province', type: 'select', cascader: ['city'] },
    { prop: 'city', type: 'select', dicUrl: '/cities/{{key}}', ...(third ? { cascader: ['area'] } : {}), ...child },
    ...(third ? [{ prop: 'area', type: 'select', dicUrl: '/areas/{{key}}' }] : []),
    { prop: 'note' },
  ];
}

async function formFor(t, config) {
  const form = await mountForm(config);
  t.after(() => form.unmount());
  return form;
}

test('an external parent patch clears omitted children while ordinary fields still merge', async t => {
  const network = networkFor();
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1', note: 'Keep' },
    option: { column: columns() }, axios: network.axios,
  });
  await form.replace({ province: 'B' });
  assert.equal(form.model.value.city, '');
  assert.equal(form.model.value.note, 'Keep');
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'Old' }] });
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'New' }] });
  await flush();
  assert.equal(form.model.value.city, '');
  assert.equal(Object.hasOwn(form.model.value, '$city'), false);
  assert.deepEqual(form.vm.DIC.city, [{ value: 'B1', label: 'New' }]);
  await form.replace({ note: 'Changed' });
  assert.equal(form.model.value.province, 'B');
  assert.equal(form.model.value.note, 'Changed');
  assert.deepEqual(form.warnings, []);
});

test('a multi-child patch retains the supplied child and clears omitted siblings and descendants', async t => {
  const network = networkFor();
  const config = columns(true);
  config[0].cascader.push('county');
  config.push({ prop: 'county', type: 'select', dicUrl: '/counties/{{key}}' });
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1', area: 'A11', county: 'A2' },
    option: { column: config }, axios: network.axios,
  });
  await form.replace({ province: 'B', city: 'B1' });
  assert.equal(form.model.value.city, 'B1');
  assert.equal(form.model.value.area, '');
  assert.equal(form.model.value.county, '');
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'City B' }] });
  network.get('/areas/B1').resolve({ data: [{ value: 'B11', label: 'Area B' }] });
  network.get('/counties/B').resolve({ data: [{ value: 'B2', label: 'County B' }] });
  network.get('/areas/A1').resolve({ data: [{ value: 'A11', label: 'Old area' }] });
  await flush();
  assert.equal(form.model.value.city, 'B1');
  assert.equal(form.model.value.area, '');
  assert.equal(form.model.value.county, '');
  assert.equal(form.model.value.$city, 'City B');
  assert.deepEqual(form.vm.DIC.area, [{ value: 'B11', label: 'Area B' }]);
});

test('a three-level parent-only patch invalidates both old descendant requests', async t => {
  const network = networkFor();
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1', area: 'A11' },
    option: { column: columns(true) }, axios: network.axios,
  });
  await form.replace({ province: 'B' });
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'Old city' }] });
  network.get('/areas/A1').resolve({ data: [{ value: 'A11', label: 'Old area' }] });
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'City B' }] });
  await flush();
  assert.equal(form.model.value.city, '');
  assert.equal(form.model.value.area, '');
  assert.deepEqual(form.vm.DIC.area, []);
  assert.equal(network.requests.some(request => request.url === '/areas/'), false);
  assert.equal(form.vm.dicLoading, false);
});

test('a full three-level detail retains explicit values and refreshes each dictionary', async t => {
  const network = networkFor();
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1', area: 'A11' },
    option: { column: columns(true) }, axios: network.axios,
  });
  const detail = { province: 'B', city: 'B1', area: 'B11' };
  await form.replace(detail);
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'City B' }] });
  network.get('/areas/B1').resolve({ data: [{ value: 'B11', label: 'Area B' }] });
  network.get('/cities/A').resolve({ data: [{ value: 'A1', label: 'Old city' }] });
  network.get('/areas/A1').resolve({ data: [{ value: 'A11', label: 'Old area' }] });
  await flush();
  assert.equal(form.model.value.city, 'B1');
  assert.equal(form.model.value.area, 'B11');
  assert.equal(form.model.value.$city, 'City B');
  assert.equal(form.model.value.$area, 'Area B');
  assert.deepEqual(detail, { province: 'B', city: 'B1', area: 'B11' });
});

test('a retained unchanged middle value still reloads its descendant dictionary', async t => {
  const network = networkFor();
  const form = await formFor(t, {
    value: { province: 'A', city: 'Shared', area: 'Old' },
    option: { column: columns(true) }, axios: network.axios,
  });
  await form.replace({ province: 'B', city: 'Shared', area: 'New' });
  network.get('/areas/Shared', 0).resolve({ data: [{ value: 'Old', label: 'Old area' }] });
  network.get('/areas/Shared', 1).resolve({ data: [{ value: 'New', label: 'New area' }] });
  network.get('/cities/B').resolve({ data: [{ value: 'Shared', label: 'Shared city' }] });
  await flush();
  assert.equal(form.model.value.area, 'New');
  assert.equal(form.model.value.$area, 'New area');
  assert.deepEqual(form.vm.DIC.area, [{ value: 'New', label: 'New area' }]);
});

test('an explicitly null child stays cleared despite cascaderIndex', async t => {
  const network = networkFor();
  const form = await formFor(t, {
    value: { province: 'A', city: 'A1' },
    option: { column: columns(false, { cascaderIndex: 0 }) }, axios: network.axios,
  });
  await form.replace({ province: 'B', city: null });
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'Default city' }] });
  await flush();
  assert.equal(form.model.value.city, null);
});

test('explicitly null descendants survive an omitted middle level being selected automatically', async t => {
  const network = networkFor();
  const config = columns(true, { cascaderIndex: 0, bind: 'profile.city' });
  config[2].cascaderIndex = 0;
  config[2].dicQuery = { profile: '{{profile}}' };
  const form = await formFor(t, {
    value: { province: 'A', profile: { city: 'A1' }, area: 'A11' },
    option: { column: config }, axios: network.axios,
  });
  await form.replace({ province: 'B', area: null });
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'Default city' }] });
  await flush();
  assert.equal(network.get('/areas/B1').params.profile.city, 'B1');
  network.get('/areas/B1').resolve({ data: [{ value: 'B11', label: 'Default area' }] });
  await flush();
  assert.equal(form.model.value.city, 'B1');
  assert.equal(form.model.value.area, null);
});

test('a supplied binding root preserves the bound child value from a detail patch', async t => {
  const network = networkFor();
  const form = await formFor(t, {
    value: { province: 'A', profile: { city: 'A1' } },
    option: { column: columns(false, { bind: 'profile.city' }) }, axios: network.axios,
  });
  await form.replace({ province: 'B', profile: { city: 'B1' } });
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'City B' }] });
  await flush();
  assert.equal(form.model.value.city, 'B1');
  assert.equal(form.model.value.profile.city, 'B1');
  assert.equal(form.model.value.$city, 'City B');
});

test('an omitted bound child clears its alias and nested value before dictionary parameters are captured', async t => {
  const network = networkFor();
  const form = await formFor(t, {
    value: { province: 'A', profile: { city: 'A1' } },
    option: { column: columns(false, { bind: 'profile.city', dicQuery: { profile: '{{profile}}' } }) },
    axios: network.axios,
  });
  await form.replace({ province: 'B' });
  assert.equal(form.model.value.city, '');
  assert.equal(form.model.value.profile.city, '');
  assert.equal(network.get('/cities/B').params.profile.city, '');
  network.get('/cities/B').resolve({ data: [{ value: 'B1', label: 'City B' }] });
  await flush();
  assert.equal(form.model.value.city, '');
  assert.equal(form.model.value.profile.city, '');
  assert.deepEqual(form.warnings, []);
});
