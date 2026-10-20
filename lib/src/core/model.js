/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

var _cloneDeep = require('lodash/cloneDeep');
var isEqual = require('lodash/isEqual');
var vue = require('vue');

function _interopDefault (e) { return e && e.__esModule ? e : { default: e }; }

var _cloneDeep__default = /*#__PURE__*/_interopDefault(_cloneDeep);
var isEqual__default = /*#__PURE__*/_interopDefault(isEqual);

// Props, the editable model and emitted payloads must not share mutable values.
const cloneModel = (value) => _cloneDeep__default.default(vue.toRaw(value));
const isModelEqual = (left, right) => isEqual__default.default(left, right);
// Form has historically merged root fields. Preserve omitted fields and keep
// unchanged nested references stable so an echoed v-model does not retrigger it.
const syncModel = (target, source = {}) => {
    let changed = false;
    Object.keys(source || {}).forEach((prop) => {
        if (!Object.prototype.hasOwnProperty.call(target, prop) ||
            !isModelEqual(target[prop], source[prop])) {
            target[prop] = cloneModel(source[prop]);
            changed = true;
        }
    });
    return changed;
};

exports.cloneModel = cloneModel;
exports.isModelEqual = isModelEqual;
exports.syncModel = syncModel;
