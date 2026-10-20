/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import create from '../../../src/core/create.mjs';
import '../../core/components/icon/index.mjs';
import script$1 from '../../core/components/icon/index2.mjs';

var script = create({
  name: "data-list",
  components: {
    iconTemp: script$1
  },
  data() {
    return {};
  },
  props: {
    option: {
      type: Object,
      default: () => ({})
    }
  },
  computed: {
    title() {
      return this.option.title;
    },
    data() {
      return this.option.data || [];
    }
  },
  methods: {
    handleClick(item) {
      this.$emit('click', item);
      item.click && item.click(item);
    }
  }
});

export { script as default };
