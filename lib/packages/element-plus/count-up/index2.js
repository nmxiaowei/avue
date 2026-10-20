/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_core_create = require('../../../src/core/create.js');

var script = src_core_create.default({
  name: "count-up",
  props: {
    animation: {
      type: Boolean,
      default: true
    },
    start: {
      type: Number,
      required: false,
      default: 0
    },
    end: {
      required: true
    },
    decimals: {
      type: Number,
      required: false,
      default: 0
    },
    duration: {
      type: Number,
      required: false,
      default: 2
    },
    options: {
      type: Object,
      required: false,
      default () {
        return {};
      }
    },
    callback: {
      type: Function,
      required: false,
      default: () => { }
    }
  },
  data () {
    return {
      c: null
    };
  },
  watch: {
    decimals () {
      if (this.c && this.c.update) {
        this.c.update(this.end);
      }
    },
    end (value) {
      if (this.c && this.c.update) {
        this.c.update(value);
      }
    }
  },
  mounted () {
    if (this.animation) {
      this.init();
    }

  },
  methods: {
    async init () {
      if (this.c || typeof window === 'undefined') return;
      const { default: CountUp } = await import('countup.js');
      if (!this.c) {
        this.c = new CountUp(
          this.$el,
          this.start,
          this.end,
          this.decimals,
          this.duration,
          this.options
        );
        this.c.start();
      }
    },
    pauseResume () {
      if (this.c && this.c.pauseResume) {
        this.c.pauseResume();
      }
    },
    reset () {
      if (this.c && this.c.reset) {
        this.c.reset();
      }
    },
    update (newEndVal) {
      if (this.c && this.c.update) {
        this.c.update(newEndVal);
      }
    },
    destroy () {
      this.c = null;
    }
  },
  beforeUnmount () {
    this.destroy();
  },

});

exports.default = script;
