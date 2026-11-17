/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import create from '../../../../src/core/create.mjs';
import locale from '../../../../src/core/locale.mjs';

var script = create({
  name: 'crud-query-views',
  inject: ['crud'],
  mixins: [locale],
  data() { return { name: '' }; },
  computed: {
    busy() { return this.crud.queryViewLoading || this.crud.queryViewApplying; },
    active() { return this.crud.queryViews.find(view => view.id === this.crud.activeQueryViewId); },
  },
  watch: {
    active: { immediate: true, handler(view) { this.name = view ? view.name : ''; } },
  },
  methods: {
    saveNew() { return this.crud.saveQueryView(this.name); },
    saveCurrent() { return this.active && this.crud.saveQueryView(this.name, this.active.id); },
    rename() { return this.active && this.crud.renameQueryView(this.active.id, this.name); },
  },
});

export { script as default };
