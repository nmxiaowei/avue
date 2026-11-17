/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_core_locale = require('../../../src/core/locale.js');
var src_core_create = require('../../../src/core/create.js');
var packages_core_common_props = require('../../core/common/props.js');
var packages_core_common_event = require('../../core/common/event.js');
var src_core_model = require('../../../src/core/model.js');

var script = src_core_create.default({
  name: "checkbox",
  props: {
    fill: String,
    textColor: String,
    all: {
      type: Boolean,
      default: false
    }
  },
  mixins: [packages_core_common_props.default(), packages_core_common_event.default(), src_core_locale.default],
  data () {
    return {
      checkAll: false,
      isIndeterminate: false,
      name: 'checkbox',
    };
  },
  watch: {
    dic: {
      handler () { this.handleCheckChange(); },
      deep: true
    },
    text: {
      handler () {
        this.handleCheckChange();
      },
      deep: true
    },
    valueKey () { this.handleCheckChange(); },
    disabledKey () { this.handleCheckChange(); },
    all () { this.handleCheckChange(); },
  },
  created () { },
  mounted () { },
  methods: {
    handleCheckAll (val) {
      if (!this.all) return
      const availableOptions = this.dic.filter(item => !item[this.disabledKey]);
      const selected = Array.isArray(this.text) ? src_core_model.cloneModel(this.text) : [];
      const values = availableOptions.map(item => item[this.valueKey]);
      if (val) {
        values.forEach(value => {
          if (!selected.some(item => src_core_model.isModelEqual(item, value))) selected.push(src_core_model.cloneModel(value));
        });
        this.text = selected;
      } else {
        this.text = selected.filter(value => !values.some(item => src_core_model.isModelEqual(item, value)));
      }
      this.handleCheckChange();
    },
    handleCheckChange () {
      if (!this.all) return
      const selected = Array.isArray(this.text) ? this.text : [];
      const available = this.dic.filter(item => !item[this.disabledKey]);
      const availableCount = available.length;
      const checkedCount = available.filter(item => selected.some(value => src_core_model.isModelEqual(value, item[this.valueKey]))).length;
      this.checkAll = availableCount > 0 && checkedCount === availableCount;
      this.isIndeterminate = checkedCount > 0 && checkedCount < availableCount;
    }
  }
});

exports.default = script;
