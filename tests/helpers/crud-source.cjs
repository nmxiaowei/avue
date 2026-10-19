const { createSourceLoader: createLoader, uiComponentMock, repository } = require('./source-loader.cjs');
const { renderer, hostNode, flush, vue } = require('./vue-renderer.cjs');
const { h, ref } = vue;

function createSourceLoader() {
  return createLoader({ resolveMock: uiComponentMock });
}

function snapshot(value) {
  return JSON.parse(JSON.stringify(value));
}

async function mountCrud(initialValue = {}, harnessOptions = {}) {
  const loader = createSourceLoader();
  const crudOptions = loader.component('packages/element-plus/crud/index.vue');
  const dialogOptions = loader.component('packages/element-plus/crud/dialog/dialog-form.vue');
  const utilities = loader.load('src/utils/util.ts');
  const validations = loader.load('src/utils/validate.ts');
  const model = loader.load('src/core/model.ts');
  const parentValue = ref(initialValue);
  const crudRef = ref(null);
  const events = [];
  const apiCalls = [];
  const warnings = [];
  const errors = [];
  const formSurface = harnessOptions.realForm
    ? loader.component('packages/element-plus/form/index.vue')
    : {
      emits: ['update:modelValue', 'change', 'submit'],
      props: ['modelValue', 'option'],
      methods: {
        emitValue(value) { this.$emit('update:modelValue', value); this.$emit('change', value); },
        submit() { this.$emit('submit', model.cloneModel(this.modelValue), this.hide); return 'submitted'; },
        hide() {},
        clearValidate(...args) { apiCalls.push(['clearValidate', ...args]); return 'cleared'; },
        validate(...args) { apiCalls.push(['validate', ...args]); return 'validated'; },
        resetForm(...args) { apiCalls.push(['resetForm', ...args]); return 'reset'; },
        validateField(...args) { apiCalls.push(['validateField', ...args]); return 'field validated'; },
        getPropRef(...args) { apiCalls.push(['getPropRef', ...args]); return 'prop ref'; },
      },
      render: () => h('form'),
    };
  if (harnessOptions.realForm) {
    const validationSurface = {
      methods: {
        validate(callback) { callback(true, {}); },
        clearValidate() { apiCalls.push(['clearValidate']); },
      },
      render: () => h('form'),
    };
    formSurface.render = function () { return h(validationSurface, { ref: 'form' }); };
  }
  dialogOptions.render = function () {
    return this.boxVisible ? h(formSurface, {
      ref: 'tableForm', option: this.option, modelValue: this.crud.tableForm,
      'onUpdate:modelValue': this.handleModelValue,
      onChange: this.handleChange,
      onSubmit: this.handleSubmit,
    }) : null;
  };
  crudOptions.render = function () { return h(dialogOptions, { ref: 'dialogForm' }); };
  const app = renderer.createApp({
    render() {
      return h(crudOptions, {
        ref: crudRef, modelValue: parentValue.value, data: [],
        option: { column: [{ prop: 'title' }, { prop: 'tags', type: 'checkbox' }], ...harnessOptions.option },
        beforeOpen(done, type) {
          events.push({ name: 'beforeOpen', type });
          if (harnessOptions.beforeOpen) harnessOptions.beforeOpen(done, type, parentValue);
          else done();
        },
        'onUpdate:modelValue': value => {
          events.push({ name: 'update:modelValue', value, snapshot: snapshot(value) });
          harnessOptions.onUpdate?.(value);
          if (harnessOptions.consumeUpdates !== false) {
            parentValue.value = harnessOptions.deepCopyEcho ? snapshot(value) : value;
          }
        },
        onChange: value => {
          events.push({ name: 'change', value, snapshot: snapshot(value) });
          harnessOptions.onChange?.(value);
        },
        onRowSave: (...args) => events.push({ name: 'row-save', args, snapshot: snapshot(args[0]) }),
        onRowUpdate: (...args) => events.push({ name: 'row-update', args, snapshot: snapshot(args[0]) }),
      });
    },
  });
  Object.assign(app.config.globalProperties, utilities, validations, {
    $AVUE: { optionValidate: false, crudOption: {}, formOption: {}, tableSize: 'default', formSize: 'default' },
    $uploadFun: () => ({}),
  });
  app.config.warnHandler = message => warnings.push(message);
  app.config.errorHandler = error => errors.push(String(error?.message || error));
  app.mount(hostNode('root'));
  await flush();
  return {
    vm: crudRef.value, parentValue, events, apiCalls, warnings, errors, model,
    get dialog() { return crudRef.value.$refs.dialogForm; },
    get form() { return crudRef.value.$refs.dialogForm.$refs.tableForm; },
    async replace(value) { parentValue.value = value; await flush(); },
    async unmount() { app.unmount(); await flush(); },
  };
}

module.exports = { createSourceLoader, mountCrud, flush, snapshot, vue, renderer, hostNode, repository };
