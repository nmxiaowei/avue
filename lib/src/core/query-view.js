/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

var src_core_model = require('./model.js');

const PREFIX = 'AVUE_QUERY_VIEWS:';
let nextId = 0;
const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
const isRecord = (value) => !!value && Object.prototype.toString.call(value) === '[object Object]';
const getSearchDatePaths = (search) => {
    const paths = [];
    const ancestors = new WeakSet();
    const visit = (value, path) => {
        if (value instanceof Date) {
            if (Number.isFinite(value.getTime()))
                paths.push(path);
            return;
        }
        if (!value || typeof value !== 'object' || ancestors.has(value))
            return;
        ancestors.add(value);
        Object.keys(value).forEach((key) => visit(value[key], [...path, key]));
        ancestors.delete(value);
    };
    visit(search, []);
    return paths;
};
const restoreSearchDates = (search, paths) => {
    if (!Array.isArray(paths))
        return;
    paths.forEach((path) => {
        if (!Array.isArray(path) || !path.length || path.some((key) => typeof key !== 'string'))
            return;
        let parent = search;
        for (const key of path.slice(0, -1)) {
            if (!parent || typeof parent !== 'object' || !own(parent, key))
                return;
            parent = parent[key];
        }
        const key = path[path.length - 1];
        if (!parent || typeof parent !== 'object' || !own(parent, key) || typeof parent[key] !== 'string')
            return;
        const value = new Date(parent[key]);
        if (Number.isFinite(value.getTime()))
            Object.defineProperty(parent, key, {
                value, enumerable: true, writable: true, configurable: true,
            });
    });
};
class QueryViewError extends Error {
    constructor(code) { super(code); this.code = code; }
}
const queryViewColumns = (columns = []) => {
    const list = Array.isArray(columns) ? columns : Object.keys(columns || {}).map((prop) => {
        var _a;
        return ({
            ...(columns[prop] || {}), prop: ((_a = columns[prop]) === null || _a === void 0 ? void 0 : _a.prop) || prop,
        });
    });
    return list.filter((column) => column && typeof column === 'object');
};
const queryViewLeafColumns = (columns = []) => {
    const result = [];
    queryViewColumns(columns).forEach((column) => {
        if (Array.isArray(column.children) && column.children.length)
            result.push(...queryViewLeafColumns(column.children));
        else if (typeof column.prop === 'string')
            result.push(column);
    });
    return result;
};
const queryViewLayoutProps = (columns = []) => {
    const result = new Set();
    queryViewColumns(columns).forEach((column) => {
        if (typeof column.prop === 'string')
            result.add(column.prop);
        if (Array.isArray(column.children))
            queryViewLayoutProps(column.children).forEach((prop) => result.add(prop));
    });
    return result;
};
const LAYOUT_KEYS = ['hide', 'fixed', 'width'];
// Query views restore presentation only. Filter choices and sorting capabilities
// belong to the current schema, including when reading older column-state data.
const createQueryColumnState = (columns = []) => {
    const state = { version: 1, columns: [] };
    const visit = (list) => {
        list.forEach((column, order) => {
            if (typeof column.prop === 'string') {
                const item = { prop: column.prop, order };
                LAYOUT_KEYS.forEach((key) => {
                    if (column[key] !== undefined)
                        Object.assign(item, { [key]: src_core_model.cloneModel(column[key]) });
                });
                state.columns.push(item);
            }
            if (Array.isArray(column.children))
                visit(column.children);
        });
    };
    visit(queryViewColumns(columns));
    return state;
};
const applyQueryColumnState = (columns, state) => {
    if (!state || !Array.isArray(state.columns))
        return columns;
    const saved = new Map(state.columns.filter((item) => item && typeof item.prop === 'string')
        .map((item) => [item.prop, item]));
    const visit = (list) => {
        const originalOrder = new Map(list.map((column, index) => [column, index]));
        list.forEach((column) => {
            const item = saved.get(column.prop);
            if (item)
                LAYOUT_KEYS.forEach((key) => {
                    if (item[key] !== undefined)
                        column[key] = src_core_model.cloneModel(item[key]);
                });
            if (Array.isArray(column.children))
                visit(column.children);
        });
        list.sort((left, right) => {
            var _a, _b;
            const leftOrder = (_a = saved.get(left.prop)) === null || _a === void 0 ? void 0 : _a.order;
            const rightOrder = (_b = saved.get(right.prop)) === null || _b === void 0 ? void 0 : _b.order;
            return (Number.isFinite(leftOrder) ? leftOrder : originalOrder.get(left)) -
                (Number.isFinite(rightOrder) ? rightOrder : originalOrder.get(right)) ||
                originalOrder.get(left) - originalOrder.get(right);
        });
    };
    visit(columns);
    return columns;
};
const queryViewFields = (columns = []) => {
    const fields = [];
    queryViewLeafColumns(columns).forEach((column) => {
        fields.push(column.prop);
        if (column.searchProp)
            fields.push(column.searchProp);
    });
    return Array.from(new Set(fields));
};
const normalizeQuerySort = (value, props) => {
    const prop = value && (value.prop || value.property);
    return typeof prop === 'string' && (!props || props.has(prop)) &&
        ['ascending', 'descending'].includes(value.order)
        ? { prop, order: value.order } : null;
};
const normalizeQueryViews = (input) => {
    if (input == null)
        return [];
    const list = Array.isArray(input) ? input : input.version === 1 ? input.views : null;
    if (!Array.isArray(list))
        throw new QueryViewError('invalidCache');
    const ids = new Set();
    const names = new Set();
    return list.map((item) => {
        if (!isRecord(item) || typeof item.id !== 'string' || !item.id ||
            typeof item.name !== 'string' || !item.name.trim() || !isRecord(item.search) ||
            (item.version !== undefined && item.version !== 1))
            throw new QueryViewError('invalidCache');
        const name = item.name.trim();
        if (ids.has(item.id) || names.has(name.toLowerCase()))
            throw new QueryViewError('invalidCache');
        ids.add(item.id);
        names.add(name.toLowerCase());
        const filters = {};
        const search = src_core_model.cloneModel(item.search);
        // JSON omits undefined object values. Keep explicit clears distinct from
        // fields introduced by a later schema, which should retain their defaults.
        (Array.isArray(item.emptySearchFields) ? item.emptySearchFields : []).forEach((prop) => {
            if (typeof prop === 'string' && !own(search, prop))
                search[prop] = undefined;
        });
        const emptySearchFields = Object.keys(search).filter((prop) => search[prop] === undefined);
        // Only fields recorded as real Dates are revived. ISO business strings
        // without date metadata retain their original model type.
        restoreSearchDates(search, item.searchDatePaths);
        const searchDatePaths = getSearchDatePaths(search);
        Object.keys(item.filters || {}).forEach((prop) => {
            if (Array.isArray(item.filters[prop]))
                filters[prop] = src_core_model.cloneModel(item.filters[prop]);
        });
        return {
            version: 1,
            id: item.id,
            name,
            search,
            ...(emptySearchFields.length ? { emptySearchFields } : {}),
            ...(searchDatePaths.length ? { searchDatePaths } : {}),
            fields: Array.isArray(item.fields) ? item.fields.filter((prop) => typeof prop === 'string') : [],
            sort: normalizeQuerySort(item.sort),
            filters,
            columns: src_core_model.cloneModel(item.columns && Array.isArray(item.columns.columns)
                ? item.columns : { version: 1, columns: [] }),
            ...(Number.isFinite(item.pageSize) && item.pageSize > 0 ? { pageSize: item.pageSize } : {}),
        };
    });
};
const upsertQueryView = (views, value, name, id) => {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed)
        throw new QueryViewError('invalidName');
    if (id && !views.some((view) => view.id === id))
        throw new QueryViewError('notFound');
    if (views.some((view) => view.id !== id && view.name.toLowerCase() === trimmed.toLowerCase())) {
        throw new QueryViewError('duplicateName');
    }
    const view = normalizeQueryViews([{ ...src_core_model.cloneModel(value), version: 1,
            id: id || `qv-${Date.now().toString(36)}-${(++nextId).toString(36)}`, name: trimmed }])[0];
    return { view, views: id ? views.map((item) => item.id === id ? view : src_core_model.cloneModel(item)) : [...src_core_model.cloneModel(views), view] };
};
// Saved schema fields can be dropped after a column is removed; custom-slot
// keys were never schema fields and remain valid across table revisions.
const resolveQueryView = (view, defaults, columns) => {
    var _a;
    const result = src_core_model.cloneModel(view);
    const fields = new Set(queryViewFields(columns));
    const leaves = new Map(queryViewLeafColumns(columns).map((column) => [column.prop, column]));
    const props = new Set(leaves.keys());
    const layoutProps = queryViewLayoutProps(columns);
    const search = {};
    Object.keys(defaults.search).forEach((prop) => {
        if (!defaults.fields.includes(prop) || fields.has(prop))
            search[prop] = src_core_model.cloneModel(defaults.search[prop]);
    });
    Object.keys(view.search).forEach((prop) => {
        if (!view.fields.includes(prop) || fields.has(prop))
            search[prop] = src_core_model.cloneModel(view.search[prop]);
    });
    result.search = search;
    result.sort = normalizeQuerySort(view.sort, props);
    if (result.sort && ((_a = leaves.get(result.sort.prop)) === null || _a === void 0 ? void 0 : _a.sortable) === false)
        result.sort = null;
    result.filters = {};
    Object.keys(view.filters).forEach((prop) => {
        const column = leaves.get(prop);
        if (!column || column.filters === false)
            return;
        if (Array.isArray(column.filters)) {
            const choices = column.filters.filter((item) => item && own(item, 'value'));
            const selected = view.filters[prop].filter((value) => choices.some((item) => src_core_model.isModelEqual(item.value, value)));
            if (selected.length)
                result.filters[prop] = src_core_model.cloneModel(selected);
        }
        else
            result.filters[prop] = src_core_model.cloneModel(view.filters[prop]);
    });
    result.columns.columns = result.columns.columns.filter((column) => column && layoutProps.has(column.prop));
    return result;
};
const getQueryViewStorageKey = (key) => `${PREFIX}${key}`;
const normalizeQueryViewStorage = (type) => type === 'session' || type === 'sessionStorage' ? 'sessionStorage' : 'localStorage';
const storageFor = (type) => {
    if (typeof window === 'undefined')
        return null;
    return normalizeQueryViewStorage(type) === 'sessionStorage' ? window.sessionStorage : window.localStorage;
};
const loadQueryViews = (key, type) => {
    if (!key)
        return { views: [] };
    let raw;
    try {
        const storage = storageFor(type);
        if (!storage)
            return { views: [], error: 'storageUnavailable' };
        raw = storage.getItem(getQueryViewStorageKey(key));
    }
    catch (_a) {
        return { views: [], error: 'storageUnavailable' };
    }
    if (!raw)
        return { views: [] };
    try {
        return { views: normalizeQueryViews(JSON.parse(raw)) };
    }
    catch (_b) {
        return { views: [], error: 'invalidCache' };
    }
};
const saveQueryViews = (key, views, type) => {
    if (!key)
        return {};
    try {
        const storage = storageFor(type);
        if (!storage)
            return { error: 'storageUnavailable' };
        storage.setItem(getQueryViewStorageKey(key), JSON.stringify({ version: 1, views: normalizeQueryViews(views) }));
        return {};
    }
    catch (_a) {
        return { error: 'storageUnavailable' };
    }
};
const clearPreviousQuery = (current, next) => {
    const result = src_core_model.cloneModel(next);
    Object.keys(current || {}).forEach((prop) => {
        if (own(next, prop))
            return;
        const value = current[prop];
        result[prop] = Array.isArray(value) ? [] : isRecord(value) ? {} :
            typeof value === 'number' || typeof value === 'boolean' ? undefined : value == null ? value : '';
    });
    return result;
};

exports.QueryViewError = QueryViewError;
exports.applyQueryColumnState = applyQueryColumnState;
exports.clearPreviousQuery = clearPreviousQuery;
exports.createQueryColumnState = createQueryColumnState;
exports.getQueryViewStorageKey = getQueryViewStorageKey;
exports.loadQueryViews = loadQueryViews;
exports.normalizeQuerySort = normalizeQuerySort;
exports.normalizeQueryViewStorage = normalizeQueryViewStorage;
exports.normalizeQueryViews = normalizeQueryViews;
exports.queryViewColumns = queryViewColumns;
exports.queryViewFields = queryViewFields;
exports.queryViewLeafColumns = queryViewLeafColumns;
exports.resolveQueryView = resolveQueryView;
exports.saveQueryViews = saveQueryViews;
exports.upsertQueryView = upsertQueryView;
