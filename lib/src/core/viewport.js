/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

const subscriptions = new WeakMap();
const getViewportWidth = () => {
    var _a, _b;
    const rootWidth = typeof document !== 'undefined' ? (_a = document.documentElement) === null || _a === void 0 ? void 0 : _a.clientWidth : 0;
    const windowWidth = typeof window !== 'undefined' ? window.innerWidth : 0;
    const bodyWidth = typeof document !== 'undefined' ? (_b = document.body) === null || _b === void 0 ? void 0 : _b.clientWidth : 0;
    return rootWidth || windowWidth || bodyWidth || 1024;
};
// Nested CRUD/Form instances share one observer rather than adding a window
// listener for every cell editor. The last subscriber releases both hooks.
const subscribeViewportWidth = (callback) => {
    var _a;
    callback(getViewportWidth());
    if (typeof window === 'undefined')
        return () => { };
    const target = window;
    let subscription = subscriptions.get(target);
    if (!subscription) {
        const listeners = new Set();
        const update = () => {
            const width = getViewportWidth();
            listeners.forEach(listener => listener(width));
        };
        (_a = target.addEventListener) === null || _a === void 0 ? void 0 : _a.call(target, 'resize', update);
        const root = typeof document !== 'undefined' ? document.documentElement : null;
        const observer = typeof target.ResizeObserver === 'function' && root
            ? new target.ResizeObserver(update) : null;
        observer === null || observer === void 0 ? void 0 : observer.observe(root);
        subscription = {
            listeners,
            stop() {
                var _a;
                (_a = target.removeEventListener) === null || _a === void 0 ? void 0 : _a.call(target, 'resize', update);
                observer === null || observer === void 0 ? void 0 : observer.disconnect();
            },
        };
        subscriptions.set(target, subscription);
    }
    subscription.listeners.add(callback);
    return () => {
        subscription.listeners.delete(callback);
        if (!subscription.listeners.size && subscriptions.get(target) === subscription) {
            subscription.stop();
            subscriptions.delete(target);
        }
    };
};

exports.getViewportWidth = getViewportWidth;
exports.subscribeViewportWidth = subscribeViewportWidth;
