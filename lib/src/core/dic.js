/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

var src_utils_util = require('../utils/util.js');
var src_utils_validate = require('../utils/validate.js');
var src_global_variable = require('../global/variable.js');

const key = 'key';
const settleDic = (task, prop, onError) => task.catch((error) => {
    if (onError)
        onError(error, prop);
    return null;
});
const getDicTemplateKeys = (column) => {
    const values = [
        column.dicUrl,
        ...Object.values(column.dicQuery || {}),
        ...Object.values(column.dicHeaders || {}),
    ];
    const keys = [];
    values.forEach((value) => {
        if (typeof value !== 'string')
            return;
        (value.match(/\{\{[^{}]+\}\}/g) || []).forEach((match) => {
            keys.push(match.slice(2, -2));
        });
    });
    return keys;
};
const isRowDicColumn = (column) => !!column.dicUrl &&
    !column.parentProp &&
    column.remote !== true &&
    column.lazy !== true &&
    column.dicFlag !== false &&
    getDicTemplateKeys(column).length > 0;
// Only track fields used by the request. Generated $labels must not reload it.
const getRowDicRequests = (columns = [], rows = [], childrenKey = src_global_variable.DIC_PROPS.children) => {
    const rowColumns = columns.filter(isRowDicColumn);
    const requests = [];
    const visit = (list) => {
        list.forEach((form) => {
            rowColumns.forEach((column) => {
                const value = form[column.prop];
                const values = getDicTemplateKeys(column).map((prop) => prop === key ? value : form[prop]);
                requests.push({
                    form,
                    column: { ...column, props: { ...column.props } },
                    value,
                    // Track in-place changes to array-valued request parameters as well.
                    context: JSON.stringify(values),
                    empty: values.some(src_utils_validate.validatenull),
                });
            });
            if (Array.isArray(form[childrenKey]))
                visit(form[childrenKey]);
        });
    };
    if (rowColumns.length)
        visit(rows);
    return requests;
};
const normalizeDicData = (list = [], props = {}, type) => {
    const valueKey = props.value || src_global_variable.DIC_PROPS.value;
    const childrenKey = props.children || src_global_variable.DIC_PROPS.children;
    if (!Array.isArray(list))
        return list;
    return list.map((ele) => {
        const item = { ...ele, [valueKey]: src_utils_util.detailDataType(ele[valueKey], type) };
        if (Array.isArray(ele[childrenKey])) {
            item[childrenKey] = normalizeDicData(ele[childrenKey], props, type);
        }
        return item;
    });
};
function getResData(data, props) {
    const bind = props.res;
    let res = data;
    const deep = data.data;
    if (bind) {
        res = src_utils_util.getAsVal(res, bind);
    }
    else if (deep) {
        res = Array.isArray(deep) ? deep : [deep];
    }
    return res;
}
const loadCascaderDic = async (columnOption = [], safe, onError) => {
    const columnList = columnOption.filter((ele) => ele.parentProp);
    const tasks = [];
    (safe.data || []).forEach((form, index) => {
        columnList.forEach((column) => {
            if (column.hide === true || column.dicFlag === false)
                return;
            const value = form[column.parentProp];
            if (src_utils_validate.validatenull(value)) {
                tasks.push(Promise.resolve({ prop: column.prop, data: [], index }));
                return;
            }
            tasks.push(settleDic(sendDic({
                url: column.dicUrl,
                props: column.props,
                method: column.dicMethod,
                headers: column.dicHeaders,
                formatter: column.dicFormatter,
                query: column.dicQuery,
                dataType: column.dataType,
                form,
                value,
            }, safe).then((data) => ({ prop: column.prop, data, index })), column.prop, onError));
        });
    });
    const result = {};
    const data = await Promise.all(tasks);
    data.forEach((item) => {
        if (!item)
            return;
        if (!result[item.index])
            result[item.index] = {};
        result[item.index][item.prop] = item.data;
    });
    return result;
};
const loadDic = async (option, safe, rowScoped = false, onError) => {
    let notList = [];
    const tasks = [];
    const column = option.column || [];
    column.forEach((ele) => {
        const url = ele.dicUrl;
        const prop = ele.prop;
        const parentProp = ele.parentProp;
        notList = notList.concat(ele.cascader || []);
        const flag = ele.dicFlag === false || ele.lazy === true || notList.includes(prop);
        if (!url || parentProp || flag || (rowScoped && isRowDicColumn(ele)))
            return;
        tasks.push(settleDic(sendDic({
            url,
            method: ele.dicMethod,
            headers: ele.dicHeaders,
            formatter: ele.dicFormatter,
            props: ele.props,
            dataType: ele.dataType,
            query: ele.dicQuery,
            form: safe.tableForm || safe.form || {},
            value: (safe.tableForm || safe.form || {})[prop],
        }, safe).then((data) => ({ prop, data })), prop, onError));
    });
    const result = {};
    const data = await Promise.all(tasks);
    data.forEach((item) => {
        if (!item)
            return;
        result[item.prop] = item.data;
    });
    return result;
};
const loadLocalDic = (option, onError) => {
    const columnData = {};
    const optionData = option.dicData || {};
    const tasks = [];
    (option.column || []).forEach((ele) => {
        const dic = ele.dicData;
        const prop = ele.prop;
        if (dic instanceof Function) {
            try {
                const dicResult = dic(ele);
                if (dicResult && typeof dicResult.then === 'function') {
                    tasks.push(settleDic(Promise.resolve(dicResult).then((res) => ({
                        prop,
                        data: normalizeDicData(res, ele.props, ele.dataType),
                    })), prop, onError));
                }
                else {
                    columnData[prop] = normalizeDicData(dicResult, ele.props, ele.dataType);
                }
            }
            catch (error) {
                tasks.push(settleDic(Promise.reject(error), prop, onError));
            }
        }
        else if (dic instanceof Array) {
            columnData[prop] = normalizeDicData(dic, ele.props, ele.dataType);
        }
        else if (Object.prototype.hasOwnProperty.call(optionData, prop)) {
            columnData[prop] = normalizeDicData(optionData[prop], ele.props, ele.dataType);
        }
    });
    return {
        data: { ...optionData, ...columnData },
        pending: Promise.all(tasks).then((items) => {
            return items.reduce((result, item) => {
                if (!item)
                    return result;
                result[item.prop] = item.data;
                return result;
            }, {});
        }),
    };
};
const sendDic = (params, safe) => {
    let { url, query, method, props, formatter, headers, value, column = {}, form = {}, dataType, } = params;
    url = column.dicUrl || url;
    method = (column.dicMethod || method || 'get').toLowerCase();
    headers = column.dicHeaders || headers || {};
    query = column.dicQuery || query || {};
    formatter = column.dicFormatter || formatter;
    props = column.props || props || {};
    dataType = column.dataType === undefined ? dataType : column.dataType;
    if (!url)
        return Promise.resolve([]);
    // Request templates and formatters must observe the same form snapshot.
    form = src_utils_util.deepClone(form);
    const list = url.match(/[^\{\}]+(?=\})/g) || [];
    list.forEach((ele) => {
        let result = ele === key ? value : form[ele];
        if (src_utils_validate.validatenull(result))
            result = '';
        url = url.replace(`{{${ele}}}`, result);
    });
    const getKey = (data) => {
        const result = {};
        Object.keys(data).forEach((ele) => {
            const eleKey = data[ele];
            if (typeof eleKey === 'string' && eleKey.match(/\{{|}}/g)) {
                const prop = eleKey.replace(/\{{|}}/g, '');
                result[ele] = prop == key ? value : form[prop];
            }
            else {
                result[ele] = eleKey;
            }
        });
        return result;
    };
    const getData = () => {
        const data = getKey(query);
        if (method == 'get')
            return { params: data };
        return { data };
    };
    const requestConfig = Object.assign({ url, method, headers: getKey(headers) }, getData());
    return Promise.resolve()
        .then(() => safe.$axios(requestConfig))
        .then(async (res) => {
        let currentList = [];
        res = res.data || {};
        if (typeof formatter === 'function') {
            currentList = await formatter(res, form);
        }
        else {
            currentList = getResData(res, props);
        }
        return normalizeDicData(currentList, props, dataType);
    });
};

exports.getRowDicRequests = getRowDicRequests;
exports.isRowDicColumn = isRowDicColumn;
exports.loadCascaderDic = loadCascaderDic;
exports.loadDic = loadDic;
exports.loadLocalDic = loadLocalDic;
exports.normalizeDicData = normalizeDicData;
exports.sendDic = sendDic;
