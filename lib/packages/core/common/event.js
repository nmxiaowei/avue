/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_core_dataformat = require('../../../src/core/dataformat.js');
var src_core_model = require('../../../src/core/model.js');
var src_utils_util = require('../../../src/utils/util.js');

const publishedModels = new WeakMap();
function event () {
    return {
        beforeUnmount() {
            publishedModels.delete(this);
        },
        methods: {
            bindEvent(name, params) {
                const dic = typeof this.getDicData === 'function' ? this.getDicData() : this.dic;
                const item = src_utils_util.findNode(dic, this.props, this.text);
                params = Object.assign(params, { column: this.column, dic, item }, this.tableData);
                if (typeof this[name] === 'function') {
                    if (name == 'change') {
                        if (this.column.cell != true) {
                            this[name](params);
                        }
                    }
                    else {
                        this[name](params);
                    }
                }
                this.$emit(name, params);
            },
            initVal() {
                this.stringMode = typeof this.modelValue == 'string';
                const published = publishedModels.get(this);
                const acknowledged = published && (src_core_model.isModelEqual(published.value, this.modelValue) ||
                    published.pending.some(value => src_core_model.isModelEqual(value, this.modelValue)));
                if (acknowledged && !src_core_model.isModelEqual(this.modelValue, this.formatModelValue(this.text))) {
                    // An acknowledged model may arrive after a newer local deep edit.
                    return false;
                }
                const value = src_core_dataformat.initVal(this.modelValue, this);
                if (!src_core_model.isModelEqual(this.text, value)) {
                    this.text = src_core_model.cloneModel(value);
                }
            },
            getLabelText(item) {
                if (this.validatenull(item))
                    return '';
                if (typeof this.typeformat === 'function') {
                    return this.typeformat(item, this.labelKey, this.valueKey);
                }
                return item[this.labelKey];
            },
            handleFocus(event) {
                this.bindEvent('focus', { value: this.modelValue, event });
            },
            handleBlur(event) {
                this.bindEvent('blur', { value: this.modelValue, event });
            },
            handleClick(event) {
                this.bindEvent('click', { value: this.modelValue, event });
            },
            emitModelValue(value) {
                const previous = publishedModels.get(this);
                if (previous && src_core_model.isModelEqual(previous.value, value))
                    return;
                const pending = (previous === null || previous === void 0 ? void 0 : previous.pending) || [];
                if (previous && !previous.settled)
                    pending.push(previous.value);
                const published = { value: src_core_model.cloneModel(value), pending, settled: false };
                // Record before emitting so reentrant or manually forwarded updates converge.
                publishedModels.set(this, published);
                this.$emit('update:modelValue', src_core_model.cloneModel(value));
                this.$nextTick(() => {
                    if (publishedModels.get(this) !== published)
                        return;
                    published.pending.length = 0;
                    published.settled = true;
                });
                return published;
            },
            formatModelValue(value) {
                let result = value;
                if (this.isJson) {
                    result = JSON.stringify(value);
                }
                else {
                    const flag = this.isString || this.isNumber || this.stringMode || this.listType === 'picture-img';
                    if (flag && Array.isArray(value)) {
                        result = value.join(this.separator);
                    }
                }
                return result;
            },
            handleChange(value) {
                const result = this.formatModelValue(value);
                const published = this.emitModelValue(result);
                if (!published)
                    return;
                // Form publishes bindings, cascades and its outer model during the Vue flush.
                // Notify business listeners afterwards, without reporting superseded edits.
                return this.$nextTick(() => {
                    if (publishedModels.get(this) !== published)
                        return;
                    this.bindEvent('change', { value: src_core_model.cloneModel(published.value) });
                });
            },
        },
    };
}

exports.default = event;
