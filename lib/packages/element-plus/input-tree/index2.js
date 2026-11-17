/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_core_create = require('../../../src/core/create.js');
var packages_core_common_props = require('../../core/common/props.js');
var packages_core_common_event = require('../../core/common/event.js');
var src_global_variable = require('../../../src/global/variable.js');
var src_core_model = require('../../../src/core/model.js');
var src_utils_util = require('../../../src/utils/util.js');

var script = src_core_create.default({
  name: "input-tree",
  mixins: [packages_core_common_props.default(), packages_core_common_event.default()],
  data () {
    return {
      netDic: [],
      loading: false,
      lazyRevision: 0,
      lazyUnmounted: false,
    };
  },
  props: {
    cacheData: [Object, Array],
    indent: Number,
    filterNodeMethod: Function,
    nodeClick: Function,
    treeLoad: Function,
    checked: Function,
    modelValue: {},
    loadingText: {
      type: String,
    },
    lazy: {
      type: Boolean,
      default: false
    },
    leafOnly: {
      type: Boolean,
      default: false
    },
    tags: {
      type: Boolean,
      default: false
    },
    limit: {
      type: Number,
      default: 0
    },
    checkOnClickLeaf: Boolean,
    filterable: {
      type: Boolean,
      default: false
    },
    checkStrictly: {
      type: Boolean,
      default: (props) => props.multiple ? false : true
    },
    accordion: {
      type: Boolean,
      default: false
    },
    parent: {
      type: Boolean,
      default: true
    },
    iconClass: {
      type: String,
    },
    defaultExpandedKeys: Array,
    checkOnClickNode: Boolean,
    expandOnClickNode: Boolean,
    defaultExpandAll: Boolean,
    popperAppendToBody: Boolean,
  },
  watch: {
    dic: {
      handler (val) {
        this.lazyRevision++;
        this.netDic = src_core_model.cloneModel(Array.isArray(val) ? val : []);
      },
      immediate: true,
      deep: true
    },
  },
  computed: {
    keysList () {
      return this.multiple ? this.text : [this.text ?? '']
    },
    treeProps () {
      const disabled = this.props.disabled || src_global_variable.DIC_PROPS.disabled;
      return Object.assign(this.deepClone(src_global_variable.DIC_PROPS), this.props, {
        isLeaf: this.leafKey,
        disabled: (data, node) => {
          const original = typeof disabled === 'function' ? disabled(data, node) : data[disabled];
          const children = data[this.childrenKey];
          const isParent = (Array.isArray(children) && children.length > 0) ||
            data[this.leafKey] === false || (node && node.isLeaf === false);
          return Boolean(original || (!this.parent && isParent));
        }
      })
    }
  },
  beforeUnmount () {
    this.lazyUnmounted = true;
    this.lazyRevision++;
  },
  methods: {
    getDicData () {
      return this.netDic;
    },
    getHalfList () {
      let list = this.$refs.tree.getCheckedNodes(false, true);
      list = list.map(ele => ele[this.valueKey]);
      return list;
    },
    checkChange (checkedNodes, checkedKeys, halfCheckedNodes, halfCheckedKeys) {
      if (typeof this.checked === "function") this.checked(checkedNodes, checkedKeys, halfCheckedNodes, halfCheckedKeys);
    },
    handleNodeClick (data, node, nodeComp) {
      if (typeof this.nodeClick === "function") this.nodeClick(data, node, nodeComp);
    },
    handleLoad (node, resolve) {
      const revision = this.lazyRevision;
      let settled = false;
      const callback = (list) => {
        if (settled) return;
        settled = true;
        const children = src_core_model.cloneModel(Array.isArray(list) ? list : []);
        this.$nextTick(() => {
          if (this.lazyUnmounted || revision !== this.lazyRevision) return;
          if (node.level === 0) {
            this.netDic = children;
          } else {
            const target = src_utils_util.findNode(this.netDic, this.props, node.key);
            if (target) target[this.childrenKey] = children;
          }
          resolve(children);
        });
      };
      this.treeLoad && this.treeLoad(node, callback);
    }
  }
});

exports.default = script;
