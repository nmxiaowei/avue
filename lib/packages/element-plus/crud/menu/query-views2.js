/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_core_create = require('../../../../src/core/create.js');
var src_core_locale = require('../../../../src/core/locale.js');

var script = src_core_create.default({
  name: 'crud-query-views',
  inject: ['crud'],
  mixins: [src_core_locale.default],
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

exports.default = script;
