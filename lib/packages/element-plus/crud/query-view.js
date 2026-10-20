/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_core_model = require('../../../src/core/model.js');
var src_core_dataformat = require('../../../src/core/dataformat.js');
var src_core_queryView = require('../../../src/core/query-view.js');

const runtimes = new WeakMap();
const runtimeFor = (safe) => {
    let state = runtimes.get(safe);
    if (!state) {
        state = { unmounted: false, epoch: 0, load: 0, write: 0, apply: 0,
            memory: new Map(), defaultsByKey: new Map(), writes: new Map() };
        runtimes.set(safe, state);
    }
    return state;
};
const memoryKey = (settings) => `${settings.storage}:${settings.key}`;
const sameSettings = (left, right) => left && right && left.key === right.key && left.storage === right.storage &&
    left.load === right.load && left.save === right.save;
const isPreparedCurrent = ({ state, epoch, write }) => !state.unmounted && state.epoch === epoch && (write === undefined || state.write === write);
var queryView = {
    emits: ['query-view-change'],
    data() {
        return {
            queryViews: [],
            activeQueryViewId: '',
            queryViewLoading: false,
            queryViewApplying: false,
            queryViewSort: null,
            queryViewFilters: {},
            queryViewError: '',
            queryViewErrorDetail: null,
        };
    },
    watch: {
        tableOption() { this.initializeQueryViews(); },
    },
    mounted() { this.initializeQueryViews(); },
    beforeUnmount() {
        const state = runtimeFor(this);
        state.unmounted = true;
        state.epoch++;
        state.load++;
        state.write++;
        state.apply++;
    },
    methods: {
        captureQuerySort(value) {
            if (!this.queryViewEnabled || this.queryViewApplying)
                return;
            runtimeFor(this).sortCaptured = true;
            this.queryViewSort = src_core_queryView.normalizeQuerySort(value);
        },
        captureQueryFilters(filters) {
            if (!this.queryViewEnabled || this.queryViewApplying)
                return;
            const next = src_core_model.cloneModel(this.queryViewFilters);
            Object.keys(filters || {}).forEach((prop) => {
                if (Array.isArray(filters[prop]))
                    next[prop] = src_core_model.cloneModel(filters[prop]);
            });
            this.queryViewFilters = next;
        },
        getQueryViewSnapshot() {
            var _a, _b, _c;
            const columns = this.columnOption || src_core_queryView.queryViewColumns(this.tableOption.column);
            return src_core_model.cloneModel({
                version: 1, id: '', name: '',
                search: this.search || {},
                fields: src_core_queryView.queryViewFields(columns),
                sort: this.queryViewSort,
                filters: this.queryViewFilters,
                columns: src_core_queryView.createQueryColumnState(columns),
                pageSize: ((_a = this.page) === null || _a === void 0 ? void 0 : _a.pageSize) || ((_c = (_b = this.$refs.tablePage) === null || _b === void 0 ? void 0 : _b.defaultPage) === null || _c === void 0 ? void 0 : _c.pageSize) || 10,
            });
        },
        setQueryViewError(error, fallback) {
            this.queryViewError = error instanceof src_core_queryView.QueryViewError ? error.code : fallback;
            this.queryViewErrorDetail = error || null;
        },
        async prepareQueryViews() {
            // HeaderSearch publishes its form defaults after mounting. Two Vue
            // flushes capture those defaults without delaying normal CRUD startup.
            await this.$nextTick();
            await this.$nextTick();
            const state = runtimeFor(this);
            if (state.unmounted || !this.queryViewEnabled)
                return null;
            const option = this.tableOption;
            const settings = {
                key: String(option.queryViewKey || option.tableId || option.columnStateKey || ''),
                storage: src_core_queryView.normalizeQueryViewStorage(option.queryViewStorage),
                load: option.queryViewLoad,
                save: option.queryViewSave,
            };
            if (!sameSettings(state.settings, settings)) {
                const context = memoryKey(settings);
                if (state.context !== context) {
                    const previousContext = state.context;
                    state.context = context;
                    state.defaults = src_core_model.cloneModel(state.defaultsByKey.get(context));
                    if (previousContext !== undefined || !state.sortCaptured) {
                        this.queryViewSort = src_core_queryView.normalizeQuerySort(option.defaultSort);
                    }
                    const filters = {};
                    src_core_queryView.queryViewLeafColumns(this.columnOption || []).forEach((column) => {
                        if (Array.isArray(column.filteredValue))
                            filters[column.prop] = src_core_model.cloneModel(column.filteredValue);
                    });
                    this.queryViewFilters = previousContext === undefined
                        ? { ...filters, ...this.queryViewFilters } : filters;
                }
                state.epoch++;
                state.load++;
                state.write++;
                state.apply++;
                state.settings = settings;
                this.queryViews = src_core_model.cloneModel(state.memory.get(memoryKey(settings)) || []);
                this.activeQueryViewId = '';
                this.queryViewLoading = false;
                this.queryViewApplying = false;
            }
            if (!state.defaults) {
                state.defaults = this.getQueryViewSnapshot();
                state.defaultsByKey.set(memoryKey(settings), src_core_model.cloneModel(state.defaults));
            }
            return { state, settings, epoch: state.epoch };
        },
        async initializeQueryViews() {
            if (!this.queryViewEnabled) {
                const state = runtimeFor(this);
                if (state.settings) {
                    state.epoch++;
                    state.settings = undefined;
                    this.queryViewLoading = false;
                    this.queryViewApplying = false;
                }
                return;
            }
            const prepared = await this.prepareQueryViews();
            if (!prepared || prepared.state.loadedEpoch === prepared.epoch)
                return;
            prepared.state.loadedEpoch = prepared.epoch;
            await this.reloadQueryViews();
        },
        async reloadQueryViews() {
            const prepared = await this.prepareQueryViews();
            if (!prepared)
                return null;
            const { state, settings, epoch } = prepared;
            const token = ++state.load;
            state.write++;
            state.loadedEpoch = epoch;
            this.queryViewLoading = true;
            this.queryViewError = '';
            this.queryViewErrorDetail = null;
            const current = () => !state.unmounted && state.epoch === epoch && state.load === token;
            try {
                await (state.writes.get(memoryKey(settings)) || Promise.resolve()).catch(() => { });
                if (!current())
                    return null;
                let views = state.memory.get(memoryKey(settings)) || [];
                let warning = settings.key ? '' : 'memoryOnly';
                if (settings.key) {
                    if (typeof settings.load === 'function')
                        views = src_core_queryView.normalizeQueryViews(await settings.load(settings.key));
                    else {
                        const result = src_core_queryView.loadQueryViews(settings.key, settings.storage);
                        views = result.error ? views : result.views;
                        warning = result.error || '';
                    }
                }
                if (!current())
                    return null;
                this.queryViews = src_core_model.cloneModel(views);
                state.memory.set(memoryKey(settings), src_core_model.cloneModel(views));
                if (!views.some((view) => view.id === this.activeQueryViewId))
                    this.activeQueryViewId = '';
                this.queryViewError = warning;
                return src_core_model.cloneModel(views);
            }
            catch (error) {
                if (current())
                    this.setQueryViewError(error, 'loadFailed');
                return null;
            }
            finally {
                if (current())
                    this.queryViewLoading = false;
            }
        },
        async persistQueryViews(views, prepared) {
            const { state, settings, epoch } = prepared;
            const token = ++state.write;
            prepared.write = token;
            state.load++;
            this.queryViewLoading = true;
            this.queryViewError = '';
            this.queryViewErrorDetail = null;
            const current = () => !state.unmounted && state.epoch === epoch && state.write === token;
            const context = memoryKey(settings);
            const write = (state.writes.get(context) || Promise.resolve()).catch(() => { }).then(async () => {
                if (!current())
                    return false;
                let warning = settings.key ? '' : 'memoryOnly';
                if (settings.key) {
                    if (typeof settings.save === 'function')
                        await settings.save(src_core_model.cloneModel(views), settings.key);
                    else
                        warning = src_core_queryView.saveQueryViews(settings.key, views, settings.storage).error || '';
                }
                if (!current())
                    return false;
                state.memory.set(memoryKey(settings), src_core_model.cloneModel(views));
                this.queryViews = src_core_model.cloneModel(views);
                this.queryViewError = warning;
                return true;
            });
            state.writes.set(context, write);
            try {
                return await write;
            }
            catch (error) {
                if (current())
                    this.setQueryViewError(error, 'saveFailed');
                return false;
            }
            finally {
                if (current())
                    this.queryViewLoading = false;
            }
        },
        async saveQueryView(name, id) {
            const prepared = await this.prepareQueryViews();
            if (!prepared)
                return null;
            try {
                const result = src_core_queryView.upsertQueryView(this.queryViews, this.getQueryViewSnapshot(), name, id);
                if (!await this.persistQueryViews(result.views, prepared) || !isPreparedCurrent(prepared))
                    return null;
                this.activeQueryViewId = result.view.id;
                return src_core_model.cloneModel(result.view);
            }
            catch (error) {
                this.setQueryViewError(error, 'saveFailed');
                return null;
            }
        },
        async renameQueryView(id, name) {
            const prepared = await this.prepareQueryViews();
            if (!prepared)
                return null;
            try {
                const view = this.queryViews.find((item) => item.id === id);
                if (!view)
                    throw new src_core_queryView.QueryViewError('notFound');
                const result = src_core_queryView.upsertQueryView(this.queryViews, view, name, id);
                return await this.persistQueryViews(result.views, prepared) && isPreparedCurrent(prepared) ? src_core_model.cloneModel(result.view) : null;
            }
            catch (error) {
                this.setQueryViewError(error, 'saveFailed');
                return null;
            }
        },
        async removeQueryView(id) {
            const prepared = await this.prepareQueryViews();
            if (!prepared)
                return false;
            if (!this.queryViews.some((view) => view.id === id)) {
                this.setQueryViewError(new src_core_queryView.QueryViewError('notFound'), 'saveFailed');
                return false;
            }
            const views = this.queryViews.filter((view) => view.id !== id);
            if (!await this.persistQueryViews(views, prepared) || !isPreparedCurrent(prepared))
                return false;
            if (this.activeQueryViewId === id)
                this.activeQueryViewId = '';
            return true;
        },
        async applyQueryView(id) {
            const prepared = await this.prepareQueryViews();
            if (!prepared)
                return false;
            const view = this.queryViews.find((item) => item.id === id);
            if (!view) {
                this.setQueryViewError(new src_core_queryView.QueryViewError('notFound'), 'applyFailed');
                return false;
            }
            return this.applyQueryViewState(src_core_model.cloneModel(view), prepared, id);
        },
        async resetQueryView() {
            const prepared = await this.prepareQueryViews();
            if (!prepared)
                return false;
            return this.applyQueryViewState(src_core_model.cloneModel(prepared.state.defaults), prepared, '');
        },
        async applyQueryViewState(view, prepared, id) {
            var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m;
            const { state, epoch } = prepared;
            const token = ++state.apply;
            const current = () => !state.unmounted && state.epoch === epoch && state.apply === token;
            this.queryViewApplying = true;
            this.queryViewError = '';
            this.queryViewErrorDetail = null;
            try {
                await this.$nextTick();
                if (!current())
                    return false;
                const columns = src_core_model.cloneModel(src_core_queryView.queryViewColumns(((_a = this.option) === null || _a === void 0 ? void 0 : _a.column) || this.tableOption.column));
                const defaults = src_core_model.cloneModel(state.defaults);
                const searchDefaults = src_core_dataformat.formInitVal(((_c = (_b = this.$refs.headerSearch) === null || _b === void 0 ? void 0 : _b.option) === null || _c === void 0 ? void 0 : _c.column) || []);
                Object.keys(searchDefaults).forEach((prop) => {
                    if (!defaults.fields.includes(prop))
                        defaults.search[prop] = src_core_model.cloneModel(searchDefaults[prop]);
                });
                const resolved = src_core_queryView.resolveQueryView(view, defaults, columns);
                src_core_queryView.applyQueryColumnState(columns, state.defaults.columns);
                src_core_queryView.applyQueryColumnState(columns, resolved.columns);
                src_core_queryView.queryViewLeafColumns(columns).forEach((column) => { column.filteredValue = src_core_model.cloneModel(resolved.filters[column.prop] || []); });
                this.queryViewSort = src_core_model.cloneModel(resolved.sort);
                this.queryViewFilters = src_core_model.cloneModel(resolved.filters);
                (_e = (_d = this.$refs.table) === null || _d === void 0 ? void 0 : _d.clearFilter) === null || _e === void 0 ? void 0 : _e.call(_d);
                this.tableOption.column = columns;
                this.tableOption.defaultSort = src_core_model.cloneModel(resolved.sort || {});
                const search = src_core_queryView.clearPreviousQuery(this.search || {}, resolved.search);
                this.$emit('update:search', src_core_model.cloneModel(search));
                (_h = (_g = (_f = this.$refs.headerSearch) === null || _f === void 0 ? void 0 : _f.$refs.form) === null || _g === void 0 ? void 0 : _g.setForm) === null || _h === void 0 ? void 0 : _h.call(_g, src_core_model.cloneModel(search));
                this.$emit('update:page', { ...src_core_model.cloneModel(this.page || {}), currentPage: 1,
                    pageSize: resolved.pageSize || state.defaults.pageSize || 10 });
                await this.$nextTick();
                if (!current())
                    return false;
                const table = this.$refs.table;
                (_j = table === null || table === void 0 ? void 0 : table.clearSort) === null || _j === void 0 ? void 0 : _j.call(table);
                if (resolved.sort)
                    (_k = table === null || table === void 0 ? void 0 : table.sort) === null || _k === void 0 ? void 0 : _k.call(table, resolved.sort.prop, resolved.sort.order);
                (_l = this.doLayout) === null || _l === void 0 ? void 0 : _l.call(this);
                (_m = this.saveColumnState) === null || _m === void 0 ? void 0 : _m.call(this, 'query-view');
                await this.$nextTick();
                if (!current())
                    return false;
                this.activeQueryViewId = id;
                const header = this.$refs.headerSearch;
                if (typeof (header === null || header === void 0 ? void 0 : header.searchChange) === 'function')
                    header.searchChange(src_core_model.cloneModel(search), () => { });
                else
                    this.$emit('search-change', src_core_model.cloneModel(search), () => { });
                if (current())
                    this.$emit('query-view-change', id ? src_core_model.cloneModel(resolved) : null);
                return true;
            }
            catch (error) {
                if (current())
                    this.setQueryViewError(error, 'applyFailed');
                return false;
            }
            finally {
                if (current())
                    this.queryViewApplying = false;
            }
        },
    },
};

exports.default = queryView;
