const { createSourceLoader, uiComponentMock } = require('./source-loader.cjs');
const { renderer, node, flush, deferred, vue } = require('./vue-renderer.cjs');

function createLoader() {
  return createSourceLoader({ resolveMock: uiComponentMock });
}

async function mountForm({ value = {}, option = {}, transform = value => value, axios, acceptUpdates = true } = {}) {
  const loader = createLoader();
  const component = loader.load('packages/element-plus/form/index.vue').default;
  const { cloneModel } = loader.load('src/core/model.ts');
  const model = vue.ref(value);
  const config = vue.ref({ column: [], ...option });
  const form = vue.ref();
  const updates = [];
  const changes = [];
  const submits = [];
  const controlErrors = [];
  const dictionaryErrors = [];
  const warnings = [];
  const resets = [];
  component.render = function () {
    return vue.h({
      methods: { clearValidate() {}, validate(callback) { callback(true, {}); } },
      render: () => vue.h('form'),
    }, { ref: 'form' });
  };
  const app = renderer.createApp({
    render() {
      return vue.h(component, {
        ref: form, option: config.value, modelValue: model.value,
        'onUpdate:modelValue': value => {
          updates.push(cloneModel(value));
          if (acceptUpdates) model.value = transform(value);
        },
        onChange: value => changes.push(cloneModel(value)),
        onSubmit: value => submits.push(value),
        onControlError: error => controlErrors.push(error),
        onDicError: error => dictionaryErrors.push(error),
        onResetChange: () => resets.push(cloneModel(model.value)),
      });
    },
  });
  Object.assign(app.config.globalProperties,
    loader.load('src/utils/util.ts'), loader.load('src/utils/validate.ts'), {
      $AVUE: { optionValidate: false, formOption: {} },
      $axios: axios || (() => Promise.resolve({ data: [] })),
    });
  app.config.warnHandler = message => warnings.push(message);
  app.mount(node('root'));
  await flush();
  return {
    vm: form.value, model, config, updates, changes, submits, controlErrors, dictionaryErrors, warnings, resets, loader,
    async replace(value) { model.value = value; await flush(); },
    async unmount() { app.unmount(); await flush(); },
  };
}

module.exports = { createLoader, renderer, node, flush, deferred, mountForm, vue };
