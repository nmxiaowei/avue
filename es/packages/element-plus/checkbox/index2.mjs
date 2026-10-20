/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import locale from '../../../src/core/locale.mjs';
import create from '../../../src/core/create.mjs';
import props from '../../core/common/props.mjs';
import event from '../../core/common/event.mjs';
import { isModelEqual, cloneModel } from '../../../src/core/model.mjs';

var script = create({
  name: "checkbox",
  props: {
    fill: String,
    textColor: String,
    all: {
      type: Boolean,
      default: false
    }
  },
  mixins: [props(), event(), locale],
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
      const selected = Array.isArray(this.text) ? cloneModel(this.text) : [];
      const values = availableOptions.map(item => item[this.valueKey]);
      if (val) {
        values.forEach(value => {
          if (!selected.some(item => isModelEqual(item, value))) selected.push(cloneModel(value));
        });
        this.text = selected;
      } else {
        this.text = selected.filter(value => !values.some(item => isModelEqual(item, value)));
      }
      this.handleCheckChange();
    },
    handleCheckChange () {
      if (!this.all) return
      const selected = Array.isArray(this.text) ? this.text : [];
      const available = this.dic.filter(item => !item[this.disabledKey]);
      const availableCount = available.length;
      const checkedCount = available.filter(item => selected.some(value => isModelEqual(value, item[this.valueKey]))).length;
      this.checkAll = availableCount > 0 && checkedCount === availableCount;
      this.isIndeterminate = checkedCount > 0 && checkedCount < availableCount;
    }
  }
});

export { script as default };
