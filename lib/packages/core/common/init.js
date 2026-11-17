/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_core_dic = require('../../../src/core/dic.js');
var src_global_variable = require('../../../src/global/variable.js');
var src_core_slot = require('../../../src/core/slot.js');
var src_core_option = require('../../../src/core/option.js');
var isEqual = require('lodash/isEqual');
var src_core_viewport = require('../../../src/core/viewport.js');

function _interopDefault (e) { return e && e.__esModule ? e : { default: e }; }

var isEqual__default = /*#__PURE__*/_interopDefault(isEqual);

const dicRequestStates = new WeakMap();
const dicRequestKeys = [
    'dicUrl', 'dicQuery', 'dicHeaders', 'dicMethod', 'dicFormatter',
    'props', 'dataType', 'dicFlag', 'lazy', 'remote', 'parentProp',
];
const getDicRequestState = (safe) => {
    let state = dicRequestStates.get(safe);
    if (!state) {
        state = {
            active: new Set(),
            sequence: {},
            revision: {},
            unmounted: false,
        };
        dicRequestStates.set(safe, state);
    }
    return state;
};
function init (name) {
    return {
        mixins: [src_core_slot.default],
        emits: ['update:modelValue', 'change', 'dic-error'],
        props: {
            tableData: {
                type: Object,
                default: () => {
                    return {};
                },
            },
            option: {
                type: Object,
                required: true,
                default: () => {
                    return {};
                },
            },
        },
        watch: {
            rowDicRequests(requests) {
                this.handleLoadRowDic(requests);
            },
            propOption: {
                handler(list) {
                    list.forEach((ele) => (this.objectOption[ele.prop] = ele));
                },
                deep: true,
            },
            option: {
                handler() {
                    this.init(false);
                },
                deep: true,
            },
        },
        data() {
            return {
                DIC: {},
                cascaderDIC: {},
                rowDIC: new Map(),
                rowDicOverrides: {},
                tableOption: {},
                objectOption: {},
                dicLoading: false,
                dicError: null,
                componentViewportWidth: src_core_viewport.getViewportWidth(),
            };
        },
        mounted() {
            const state = getDicRequestState(this);
            state.unmounted = false;
            state.stopViewport = src_core_viewport.subscribeViewportWidth(width => { this.componentViewportWidth = width; });
            this.init();
        },
        beforeUnmount() {
            var _a;
            const state = getDicRequestState(this);
            state.unmounted = true;
            (_a = state.stopViewport) === null || _a === void 0 ? void 0 : _a.call(state);
            state.active.clear();
        },
        computed: {
            rowDicColumns() {
                // propOption has resolved cascader parentProp; those columns keep the parent key.
                const columns = name === 'crud'
                    ? this.propOption.filter(src_core_dic.isRowDicColumn)
                    : [];
                return new Map(columns.map((column) => [column.prop, column]));
            },
            rowDicRequests() {
                if (!this.rowDicColumns.size)
                    return [];
                return src_core_dic.getRowDicRequests(Array.from(this.rowDicColumns.values()), this.data, this.childrenKey);
            },
            isMobile() {
                return this.componentViewportWidth <= 768;
            },
            resultOption() {
                return {
                    ...this.tableOption,
                    ...{
                        column: this.propOption || [],
                    },
                };
            },
            rowKey() {
                return this.tableOption.rowKey || src_global_variable.DIC_PROPS.rowKey;
            },
            formRules() {
                const result = {};
                this.propOption.forEach((ele) => {
                    if (ele.rules && ele.display !== false)
                        result[ele.prop] = ele.rules;
                });
                return result;
            },
        },
        methods: {
            init(type) {
                const globOption = this.deepClone(this.$AVUE[`${name}Option`]);
                const option = {
                    ...globOption,
                    ...this.deepClone(this.option),
                };
                this.tableOption = option;
                const componentName = name || (this.$options.name || '').replace(/^avue-/, '') || 'component';
                if (this.$AVUE.optionValidate !== false &&
                    option.optionValidate !== false) {
                    src_core_option.warnOption(src_core_option.validateOption(option, componentName), componentName);
                }
                if (name === 'crud' && typeof this.restoreColumnState === 'function') {
                    this.restoreColumnState();
                }
                const state = getDicRequestState(this);
                const previous = state.config;
                const config = {};
                this.propOption.forEach((column) => {
                    const request = {};
                    dicRequestKeys.forEach((key) => {
                        if (column[key] !== undefined)
                            request[key] = column[key];
                    });
                    config[column.prop] = {
                        request,
                        local: {
                            dicData: column.dicData,
                            optionData: (option.dicData || {})[column.prop],
                            props: column.props,
                            dataType: column.dataType,
                        },
                    };
                });
                state.config = this.deepClone(config);
                if (type !== false || !previous) {
                    this.handleLocalDic();
                    if (type !== false)
                        this.handleLoadDic();
                    return;
                }
                const localProps = new Set();
                const remoteColumns = [];
                this.propOption.forEach((column) => {
                    const prop = column.prop;
                    const before = previous[prop] || {};
                    const localChanged = !isEqual__default.default(before.local, config[prop].local);
                    const requestChanged = !isEqual__default.default(before.request, config[prop].request);
                    if (!localChanged && !requestChanged)
                        return;
                    this.invalidateDicRequest(`option-dic:${prop}`, prop);
                    if (localChanged)
                        localProps.add(prop);
                    if (requestChanged && column.dicUrl && !column.parentProp &&
                        column.dicFlag !== false && column.lazy !== true &&
                        !this.rowDicColumns.has(prop))
                        remoteColumns.push(column);
                });
                Object.keys(previous).forEach((prop) => {
                    if (!config[prop])
                        this.invalidateDicRequest(`option-dic:${prop}`, prop);
                });
                if (localProps.size)
                    this.handleLocalDic(localProps);
                remoteColumns.forEach((column) => {
                    const revision = state.revision[column.prop];
                    this.requestDic({ column }, `option-dic:${column.prop}`).then((list) => {
                        if (list && !state.unmounted && state.revision[column.prop] === revision) {
                            this.DIC[column.prop] = list;
                        }
                    });
                });
            },
            dicInit(type) {
                if (type === 'cascader') {
                    return this.handleLoadCascaderDic();
                }
                else {
                    return this.rowDicColumns.size
                        ? Promise.all([this.handleLoadDic(), this.handleLoadRowDic()])
                            .then(([result]) => result)
                        : this.handleLoadDic();
                }
            },
            updateDic(prop, list) {
                if (this.validatenull(prop))
                    return this.handleLoadDic();
                const column = this.findObject(this.propOption, prop);
                if (!column)
                    return Promise.resolve(null);
                // Invalidate every older load source for this column, without dropping
                // unrelated columns from a pending batch.
                this.invalidateDicRequest(`update:${prop}`, prop);
                const revision = getDicRequestState(this).revision[prop];
                const useRowDic = this.rowDicColumns.has(prop);
                const formatter = column.dicFormatter;
                const isCurrent = () => {
                    const state = getDicRequestState(this);
                    return !state.unmounted && state.revision[prop] === revision;
                };
                const apply = (currentList, normalized = false) => {
                    if (!isCurrent())
                        return;
                    if (!Array.isArray(currentList))
                        throw new TypeError('Dictionary formatter must return an array');
                    this.DIC[prop] = normalized ? currentList : src_core_dic.normalizeDicData(currentList, column.props, column.dataType);
                    if (useRowDic) {
                        // A pending automatic response must not replace an explicit dictionary.
                        this.rowDicOverrides[prop] = this.DIC[prop];
                    }
                };
                if (list === undefined && !this.validatenull(column.dicUrl)) {
                    if (useRowDic) {
                        return this.handleLoadRowDic();
                    }
                    return this.requestDic({
                        column,
                    }, `update:${prop}`).then((currentList) => {
                        if (currentList)
                            apply(currentList, true);
                        return currentList;
                    });
                }
                else {
                    const source = list || [];
                    if (!isCurrent())
                        return Promise.resolve(null);
                    try {
                        const formatted = source.length && typeof formatter === 'function'
                            ? formatter(this.deepClone(source), this.deepClone(this.tableForm || this.form || {}))
                            : source;
                        if (formatted && typeof formatted.then === 'function') {
                            const pending = Promise.resolve(formatted);
                            // A same-tick clear can skip the scheduled request altogether.
                            // Its formatter still needs a rejection observer.
                            pending.catch(() => { });
                            return this.runDicRequest(`update:${prop}`, () => pending, (result) => apply(result), isCurrent, prop)
                                .then((result) => result === null ? null : source);
                        }
                        apply(formatted);
                        return Promise.resolve(source);
                    }
                    catch (error) {
                        if (isCurrent())
                            this.reportDicError(`update:${prop}`, error, prop);
                        return Promise.resolve(null);
                    }
                }
            },
            handleSetDic(list, res = {}, revisions) {
                Object.keys(res).forEach((ele) => {
                    if (revisions && (revisions[ele] || 0) !==
                        (getDicRequestState(this).revision[ele] || 0))
                        return;
                    list[ele] = res[ele];
                });
            },
            handleLocalDic(props) {
                const revisions = { ...getDicRequestState(this).revision };
                const errors = [];
                const option = { ...this.resultOption };
                if (props) {
                    option.column = option.column.filter((column) => props.has(column.prop));
                    option.dicData = Object.entries(option.dicData || {}).reduce((result, [prop, data]) => {
                        if (props.has(prop))
                            result[prop] = data;
                        return result;
                    }, {});
                }
                const localDic = src_core_dic.loadLocalDic(option, (error, prop) => errors.push({ error, prop }));
                this.handleSetDic(this.DIC, localDic.data);
                return this.runDicRequest(props ? `local-dic:${Array.from(props).sort().join(',')}` : 'local-dic', () => localDic.pending, (result) => {
                    this.handleSetDic(this.DIC, result, revisions);
                    this.handleDicErrors('local-dic', errors, revisions);
                });
            },
            handleLoadDic() {
                const revisions = { ...getDicRequestState(this).revision };
                const errors = [];
                return this.runDicRequest('dic', () => src_core_dic.loadDic(this.resultOption, this, this.rowDicColumns.size > 0, (error, prop) => errors.push({ error, prop })), (result) => {
                    this.handleSetDic(this.DIC, result, revisions);
                    this.handleDicErrors('dic', errors, revisions);
                });
            },
            getRowDic(row, column) {
                var _a;
                if (this.rowDicColumns.has(column.prop)) {
                    if (Object.prototype.hasOwnProperty.call(this.rowDicOverrides, column.prop)) {
                        return this.rowDicOverrides[column.prop];
                    }
                    return (_a = this.rowDIC.get(row)) === null || _a === void 0 ? void 0 : _a[column.prop];
                }
                const cascader = (this.cascaderDIC[row.$index] || {})[column.prop];
                return column.parentProp ? cascader : cascader || this.DIC[column.prop];
            },
            handleLoadRowDic(requests = this.rowDicRequests) {
                const revisions = { ...getDicRequestState(this).revision };
                const errors = [];
                // Drop the previous page immediately; late responses are guarded by runDicRequest.
                this.rowDIC = new Map();
                this.rowDicOverrides = {};
                return this.runDicRequest('row-dic', () => Promise.all(requests.map((request) => {
                    const { column, value, empty } = request;
                    return (empty ? Promise.resolve([]) : src_core_dic.sendDic({
                        column,
                        value,
                        form: this.deepClone(request.form),
                        dataType: column.dataType,
                    }, this)).then((data) => ({ ...request, data })).catch((error) => {
                        errors.push({ error, prop: column.prop });
                        return null;
                    });
                })), (result) => {
                    const dictionaries = new Map();
                    result.forEach((item) => {
                        if (!item)
                            return;
                        const { form, column, data } = item;
                        if ((revisions[column.prop] || 0) !==
                            (getDicRequestState(this).revision[column.prop] || 0))
                            return;
                        if (!dictionaries.has(form))
                            dictionaries.set(form, {});
                        dictionaries.get(form)[column.prop] = data;
                    });
                    this.rowDIC = dictionaries;
                    this.handleDicErrors('row-dic', errors, revisions);
                });
            },
            handleLoadCascaderDic() {
                const revisions = { ...getDicRequestState(this).revision };
                const errors = [];
                return this.runDicRequest('cascader', () => src_core_dic.loadCascaderDic(this.propOption, this, (error, prop) => errors.push({ error, prop })), (result) => {
                    Object.keys(result).forEach((index) => {
                        if (!this.cascaderDIC[index])
                            this.cascaderDIC[index] = {};
                        this.handleSetDic(this.cascaderDIC[index], result[index], revisions);
                    });
                    this.handleDicErrors('cascader', errors, revisions);
                });
            },
            requestDic(params, requestType = 'manual') {
                const column = params.column || {};
                const form = params.form || this.tableForm || this.form || {};
                const prop = column.prop || params.name;
                const revision = getDicRequestState(this).revision[prop] || 0;
                const requestParams = this.deepClone({
                    ...params,
                    form,
                    value: params.value === undefined ? form[column.parentProp || prop] : params.value,
                    dataType: params.dataType === undefined ? column.dataType : params.dataType,
                });
                // Capture the form and column configuration before another model update.
                return this.runDicRequest(requestType, () => src_core_dic.sendDic(requestParams, this), undefined, () => !prop || (getDicRequestState(this).revision[prop] || 0) === revision, prop);
            },
            handleDicErrors(type, errors, revisions) {
                errors.forEach(({ error, prop }) => {
                    if ((revisions[prop] || 0) !== (getDicRequestState(this).revision[prop] || 0))
                        return;
                    this.reportDicError(type, error, prop);
                });
            },
            reportDicError(type, error, prop) {
                this.dicError = error;
                this.$emit('dic-error', { type, error, prop });
            },
            invalidateDicRequest(requestType, prop) {
                const state = getDicRequestState(this);
                state.sequence[requestType] = (state.sequence[requestType] || 0) + 1;
                if (prop)
                    state.revision[prop] = (state.revision[prop] || 0) + 1;
                state.active.forEach((token) => {
                    if (token.startsWith(`${requestType}:`))
                        state.active.delete(token);
                });
                if (!state.unmounted)
                    this.dicLoading = state.active.size > 0;
            },
            runDicRequest(requestType, request, apply, isValid, prop) {
                const state = getDicRequestState(this);
                if (state.unmounted)
                    return Promise.resolve(null);
                this.invalidateDicRequest(requestType);
                const requestId = state.sequence[requestType];
                const token = `${requestType}:${requestId}`;
                state.active.add(token);
                this.dicLoading = true;
                this.dicError = null;
                const isCurrent = () => !state.unmounted && state.sequence[requestType] === requestId &&
                    (!isValid || isValid());
                return Promise.resolve()
                    .then(() => isCurrent() ? request() : null)
                    .then((result) => {
                    if (!isCurrent())
                        return null;
                    if (apply)
                        apply(result);
                    return result;
                })
                    .catch((error) => {
                    if (isCurrent()) {
                        this.reportDicError(requestType, error, prop);
                    }
                    return null;
                })
                    .finally(() => {
                    state.active.delete(token);
                    if (!state.unmounted) {
                        this.dicLoading = state.active.size > 0;
                    }
                });
            },
        },
    };
}

exports.default = init;
