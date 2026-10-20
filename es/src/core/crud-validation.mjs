/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import Schema from '../../node_modules/.pnpm/async-validator@4.2.5/node_modules/async-validator/dist-web/index.mjs';
import get from 'lodash-es/get.js';
import has from 'lodash-es/has.js';
import toPath from 'lodash-es/toPath.js';
import { cloneModel } from './model.mjs';
import { validatenull } from '../utils/validate.mjs';

const COMPLEX_TYPES = new Set([
    'title', 'dynamic', 'upload', 'img', 'input-table', 'input-tree',
    'input-map', 'map', 'tree', 'cascader',
]);
// Group headers are presentation only. Imports use their writable leaves.
const getCrudDataColumns = (columns = [], _mode) => {
    const result = [];
    const seen = new Set();
    const visit = (input) => {
        const list = Array.isArray(input) ? input : Object.keys(input || {}).map((prop) => { var _a; return ({ ...input[prop], prop: ((_a = input[prop]) === null || _a === void 0 ? void 0 : _a.prop) || prop }); });
        list.forEach((column) => {
            if (!column || typeof column !== 'object')
                return;
            const display = validatenull(column.display) ? column.addDisplay : column.display;
            if (column.disabled === true || column.readonly === true || column.detail === true ||
                display === false || column.addDisabled === true ||
                column.addReadonly === true || column.addDetail === true || column.import === false)
                return;
            if (Array.isArray(column.children)) {
                visit(column.children);
                return;
            }
            if (typeof column.prop !== 'string' || !column.prop || seen.has(column.prop) ||
                COMPLEX_TYPES.has(column.type) || column.component || column.render || column.renderForm)
                return;
            seen.add(column.prop);
            result.push(cloneModel(column));
        });
    };
    visit(columns);
    return result;
};
const validateCrudRow = async (row, columns, options = {}) => {
    const source = cloneModel(row);
    const rules = {};
    columns.forEach((column) => {
        var _a;
        if (!column.prop)
            return;
        // Existing rows may contain only Form's alias. A missing nested path must
        // not erase it, while an explicitly present undefined remains a clear.
        if (column.bind && has(source, toPath(column.bind))) {
            source[column.prop] = cloneModel(get(source, toPath(column.bind)));
        }
        const fieldRules = cloneModel(Array.isArray(column.rules) ? column.rules : []);
        if (column.required === true && !fieldRules.some((rule) => rule.required === true)) {
            fieldRules.unshift({ required: true, message: (_a = options.requiredMessage) === null || _a === void 0 ? void 0 : _a.call(options, column) });
        }
        fieldRules.forEach((rule) => {
            if (rule.required && !rule.message && options.requiredMessage)
                rule.message = options.requiredMessage(column);
            delete rule.trigger;
        });
        if (fieldRules.length)
            rules[column.prop] = fieldRules;
    });
    if (!Object.keys(rules).length)
        return [];
    try {
        await new Schema(rules).validate(source, { firstFields: true, suppressWarning: true, suppressValidatorError: true });
        return [];
    }
    catch (error) {
        const issues = Array.isArray(error === null || error === void 0 ? void 0 : error.errors) ? error.errors : [error];
        return issues.map((issue) => ({
            prop: String((issue === null || issue === void 0 ? void 0 : issue.field) || ''),
            message: String((issue === null || issue === void 0 ? void 0 : issue.message) || issue || 'Validation failed'),
        }));
    }
};

export { getCrudDataColumns, validateCrudRow };
