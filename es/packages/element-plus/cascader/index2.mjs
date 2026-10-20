/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import create from '../../../src/core/create.mjs';
import props from '../../core/common/props.mjs';
import event from '../../core/common/event.mjs';
import { cloneModel } from '../../../src/core/model.mjs';
import { findNode } from '../../../src/utils/util.mjs';

var script = create({
  name: "cascader",
  mixins: [props(), event()],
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
        this.netDic = cloneModel(Array.isArray(value) ? value : []);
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
            const children = cloneModel(Array.isArray(list) ? list : []);
            this.$nextTick(() => {
              if (this.lazyUnmounted || revision !== this.lazyRevision) return;
              if (node.root || node.level === 0) {
                this.netDic = children;
              } else {
                const target = findNode(this.netDic, this.props, node.value);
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

export { script as default };
