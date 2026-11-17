/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

const resources = new WeakMap();
const DEFAULT_TIMEOUT = 15000;
const absoluteUrl = (url) => {
    try {
        return new URL(url, document.baseURI).href;
    }
    catch (_a) {
        return url;
    }
};
/** Concurrent callers wait for the same resource; failed loads may be retried. */
function loadScript(type = 'js', url, dom = 'body', timeout = DEFAULT_TIMEOUT) {
    if (typeof document === 'undefined')
        return Promise.reject(new Error('当前环境无法加载资源。'));
    if (!url || !url.trim())
        return Promise.reject(new TypeError('请提供有效的资源地址。'));
    const parent = dom === 'head' ? document.getElementsByTagName('head')[0] : document.body;
    if (!parent)
        return Promise.reject(new Error('未找到资源挂载节点。'));
    const isScript = type === 'js';
    const source = absoluteUrl(url);
    const key = `${isScript ? 'js' : 'css'}:${source}`;
    let entries = resources.get(parent);
    if (!entries) {
        entries = new Map();
        resources.set(parent, entries);
    }
    const cached = entries.get(key);
    if (cached && cached.element.parentNode === parent)
        return cached.promise;
    const existing = Array.from(parent.children).find(child => {
        const element = child;
        if (element.tagName.toLowerCase() !== (isScript ? 'script' : 'link'))
            return false;
        if (!isScript && element.rel && element.rel !== 'stylesheet')
            return false;
        const address = isScript ? element.src : element.href;
        return address && absoluteUrl(address) === source;
    });
    const element = existing || document.createElement(isScript ? 'script' : 'link');
    // Keep reuse of externally managed tags compatible. Their creator owns the
    // readiness contract; presence/async/document.readyState cannot prove it.
    // Resources started here always use the shared pending promise above.
    if (existing) {
        return Promise.resolve();
    }
    let resolve;
    let reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    const entry = { element, promise };
    entries.set(key, entry);
    let timer;
    let settled = false;
    const finish = (error) => {
        if (settled)
            return;
        settled = true;
        if (timer !== undefined)
            clearTimeout(timer);
        element.removeEventListener('load', onLoad);
        element.removeEventListener('error', onError);
        if (error) {
            if (entries.get(key) === entry)
                entries.delete(key);
            if (!existing)
                element.remove();
            reject(error);
        }
        else {
            resolve();
        }
    };
    const onLoad = () => finish();
    const onError = () => finish(new Error(`资源加载失败：${url}`));
    element.addEventListener('load', onLoad);
    element.addEventListener('error', onError);
    const wait = Number(timeout);
    const delay = Number.isFinite(wait) ? wait : DEFAULT_TIMEOUT;
    if (delay > 0)
        timer = setTimeout(() => finish(new Error(`资源加载超时：${url}`)), delay);
    if (!existing) {
        try {
            if (isScript) {
                element.type = 'text/javascript';
                element.src = source;
            }
            else {
                element.rel = 'stylesheet';
                element.type = 'text/css';
                element.href = source;
            }
            parent.appendChild(element);
        }
        catch (error) {
            finish(error instanceof Error ? error : new Error(String(error)));
        }
    }
    return promise;
}

exports.loadScript = loadScript;
