/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import _cloneDeep from 'lodash-es/cloneDeep.js';
import isEqual from 'lodash-es/isEqual.js';
import { toRaw } from 'vue';

// Props, the editable model and emitted payloads must not share mutable values.
const cloneModel = (value) => _cloneDeep(toRaw(value));
const isModelEqual = (left, right) => isEqual(left, right);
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

export { cloneModel, isModelEqual, syncModel };
