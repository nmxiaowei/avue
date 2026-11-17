/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var vue = require('vue');
var elementPlus = require('element-plus');
var src_locale_index = require('../../../../src/locale/index.js');
var src_utils_print = require('../../../../src/utils/print.js');

var script = vue.defineComponent({
  name: 'avue-print-preview',
  components: { ElButton: elementPlus.ElButton, ElCheckbox: elementPlus.ElCheckbox, ElCheckboxGroup: elementPlus.ElCheckboxGroup, ElDialog: elementPlus.ElDialog, ElForm: elementPlus.ElForm, ElFormItem: elementPlus.ElFormItem, ElInput: elementPlus.ElInput, ElInputNumber: elementPlus.ElInputNumber, ElOption: elementPlus.ElOption, ElRadioButton: elementPlus.ElRadioButton, ElRadioGroup: elementPlus.ElRadioGroup, ElSelect: elementPlus.ElSelect },
  props: {
    layout: { type: Object, required: true },
    columns: { type: Array, default: () => [] },
    state: { type: Object, required: true }
  },
  emits: ['change', 'print', 'close', 'retry'],
  data() {
    return {
      papers: ['A4', 'A3', 'Letter'], zoomLevels: [50, 75, 100, 125],
      zoom: 'fit', scale: 1, frameHeight: 1123,
      frame: null,
      viewportObserver: null,
      contentObserver: null,
      destroyed: false
    };
  },
  computed: {
    printing() { return this.state.status === 'printing'; },
    pagePixels() {
      const size = src_utils_print.getPrintPageSize(this.layout);
      return { width: size.width / 25.4 * 96, height: size.height / 25.4 * 96 };
    },
    sheetStyle() {
      return { width: `${this.pagePixels.width * this.scale}px`, height: `${this.frameHeight * this.scale}px` };
    },
    frameStyle() {
      return { width: `${this.pagePixels.width}px`, height: `${this.frameHeight}px`, transform: `scale(${this.scale})` };
    }
  },
  watch: {
    'state.status'(value) {
      if (value === 'ready') this.$nextTick(() => { this.observeContent(); this.measureFrame(); });
    },
    layout: { deep: true, handler() { this.$nextTick(this.measureFrame); } }
  },
  mounted() {
    this.$nextTick(this.onOpened);
    window.addEventListener('resize', this.updateScale);
  },
  beforeUnmount() {
    this.destroyed = true;
    this.viewportObserver?.disconnect();
    this.contentObserver?.disconnect();
    window.removeEventListener('resize', this.updateScale);
    this.frame = null;
  },
  methods: {
    t(key) { return src_locale_index.default.t(`printPreview.${key}`); },
    change(key, value) {
      if (this.printing || value === undefined) return;
      if (key === 'columnIndexes' && !value.length) return;
      this.$emit('change', { ...this.layout, [key]: value });
    },
    handleVisible(visible) { if (!visible && !this.printing) this.$emit('close'); },
    onOpened() {
      if (this.destroyed) return;
      const viewport = this.$refs.viewport;
      if (viewport && !this.viewportObserver && typeof ResizeObserver !== 'undefined') {
        this.viewportObserver = new ResizeObserver(() => this.updateScale());
        this.viewportObserver.observe(viewport);
      }
      if (this.frame) this.attachFrame(this.frame);
      this.updateScale();
    },
    attachFrame(frame) {
      if (this.destroyed) return;
      this.contentObserver?.disconnect();
      this.contentObserver = null;
      this.frame = frame;
      this.$nextTick(() => {
        if (this.destroyed || this.frame !== frame) return;
        const host = this.$refs.frameHost;
        if (!host) return;
        if (frame.parentElement !== host) host.replaceChildren(frame);
        frame.removeAttribute('aria-hidden');
        frame.setAttribute('title', String(this.t('title')));
        frame.scrolling = 'no';
        Object.assign(frame.style, {
          display: 'block', position: 'static', opacity: '1', pointerEvents: 'none',
          border: '0', background: '#fff'
        });
        this.observeContent();
        this.measureFrame();
      });
    },
    observeContent() {
      this.contentObserver?.disconnect();
      this.contentObserver = null;
      if (this.destroyed || this.state.status !== 'ready' || !this.frame?.contentDocument?.body || typeof ResizeObserver === 'undefined') return;
      this.contentObserver = new ResizeObserver(() => this.measureFrame());
      this.contentObserver.observe(this.frame.contentDocument.body);
    },
    measureFrame() {
      if (this.destroyed) return;
      if (this.frame) {
        const doc = this.frame.contentDocument;
        this.frame.style.width = `${this.pagePixels.width}px`;
        this.frame.style.height = `${this.pagePixels.height}px`;
        this.frameHeight = Math.ceil(Math.max(this.pagePixels.height, doc?.body?.scrollHeight || 0, doc?.documentElement?.scrollHeight || 0)) + 2;
        this.frame.style.height = `${this.frameHeight}px`;
      } else this.frameHeight = this.pagePixels.height;
      this.updateScale();
    },
    updateScale() {
      if (this.destroyed) return;
      const viewport = this.$refs.viewport;
      this.scale = this.zoom === 'fit'
        ? Math.max(0.1, Math.min(1, ((viewport?.clientWidth || this.pagePixels.width + 48) - 48) / this.pagePixels.width))
        : Number(this.zoom) / 100;
    }
  }
});

exports.default = script;
