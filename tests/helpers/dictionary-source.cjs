const { createSourceLoader } = require('./source-loader.cjs');
const { deferred, flush } = require('./vue-renderer.cjs');

const load = createSourceLoader();
const dic = load('src/core/dic.ts');
const init = load('packages/core/common/init.ts').default;
const util = load('src/utils/util.ts');
const { validatenull } = load('src/utils/validate.ts');

function fixture(option, name = 'form', axios = async () => ({ data: [] })) {
  const mixin = init(name);
  const events = [];
  const safe = {
    ...mixin.data(), option, tableOption: option, data: [], form: {}, childrenKey: 'children',
    $AVUE: { optionValidate: false }, $options: { name },
    deepClone: util.deepClone, validatenull, findObject: util.findObject,
    $axios: axios, $emit: (...args) => events.push(args), events,
    unmount() { mixin.beforeUnmount.call(safe); },
  };
  Object.assign(safe, mixin.methods);
  Object.defineProperty(safe, 'propOption', { get: () => safe.tableOption.column || [] });
  for (const key of ['resultOption', 'rowDicColumns', 'rowDicRequests']) {
    Object.defineProperty(safe, key, { get: () => mixin.computed[key].call(safe) });
  }
  return safe;
}

module.exports = { dic, fixture, deferred, flush };
