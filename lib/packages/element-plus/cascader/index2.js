/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_core_create = require('../../../src/core/create.js');
var packages_core_common_props = require('../../core/common/props.js');
var packages_core_common_event = require('../../core/common/event.js');
var src_core_model = require('../../../src/core/model.js');
var src_utils_util = require('../../../src/utils/util.js');

var script = src_core_create.default({
  name: "cascader",
  mixins: [packages_core_common_props.default(), packages_core_common_event.default()],
  data() {
    return { netDic: [], lazyRevision: 0, lazyUnmounted: false };
  },
  props: {
    clearValidate: Function,
    effect: {
      type: String,
      default: "light",
    },
    virtualScroll: {
      type: Boolean,
      default: undefined,
    },
    fitInputWidth: {
      type: Boolean,
      default: undefined,
    },
    height: Number,
    itemSize: Number,
    showCheckedStrategy: String,
    checkStrictly: {
      type: Boolean,
      default: false,
    },
    emitPath: {
      type: Boolean,
      default: true,
    },
    tags: {
      type: Boolean,
      default: false,
    },
    collapseTags: Boolean,
    collapseTagsTooltip: Boolean,
    maxCollapseTags: Number,
    expandTrigger: {
      type: String,
      default: "hover",
    },
    showAllLevels: {
      type: Boolean,
      default: true,
    },
    lazy: {
      type: Boolean,
      default: false,
    },
    lazyLoad: Function,
    filterable: {
      type: Boolean,
      default: false,
    },
    separator: {
      type: String,
    },
  },
  watch: {
    dic: {
      handler(value) {
        this.lazyRevision++;
        this.netDic = src_core_model.cloneModel(Array.isArray(value) ? value : []);
      },
      immediate: true,
      deep: true,
    },
  },
  computed: {
    allProps() {
      return {
        label: this.labelKey,
        value: this.valueKey,
        disabled: this.disabledKey,
        children: this.childrenKey,
        checkStrictly: this.checkStrictly,
        multiple: this.multiple,
        emitPath: this.emitPath,
        expandTrigger: this.props.expandTrigger,
        hoverThreshold: this.props.hoverThreshold,
        leaf: this.leafKey,
        lazy: this.lazy,
        lazyLoad: (node, resolve) => {
          const revision = this.lazyRevision;
          let settled = false;
          const callback = (list) => {
            if (settled) return;
            settled = true;
            const children = src_core_model.cloneModel(Array.isArray(list) ? list : []);
            this.$nextTick(() => {
              if (this.lazyUnmounted || revision !== this.lazyRevision) return;
              if (node.root || node.level === 0) {
                this.netDic = children;
              } else {
                const target = src_utils_util.findNode(this.netDic, this.props, node.value);
                if (target) target[this.childrenKey] = children;
              }
              resolve(children);
            });
          };
          this.lazyLoad && this.lazyLoad(node, callback);
        },
        expandTrigger: this.expandTrigger,
      };
    },
  },
  created() {},
  mounted() {},
  beforeUnmount() {
    this.lazyUnmounted = true;
    this.lazyRevision++;
  },
  methods: {
    getDicData() {
      return this.netDic;
    },
    handleValueChange(val) {
      setTimeout(() => {
        if (!this.validatenull(val) && this.rules && this.clearValidate) {
          this.clearValidate(this.prop);
        }
      });
    },
    getCheckedNodes(leafOnly = false) {
      return this.$refs.cascader.getCheckedNodes(leafOnly);
    },
  },
});

exports.default = script;
