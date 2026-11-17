/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import { reactive, createVNode, render, nextTick } from 'vue';
import '../../../packages/core/components/print-preview/index.mjs';
import { normalizePrintLayout } from '../../utils/print.mjs';
import script from '../../../packages/core/components/print-preview/index2.mjs';

/** 独立挂载预览，避免依赖调用页面的组件注册和 appContext。 */
const createPrintPreview = (options) => {
    var _a;
    const container = document.createElement('div');
    const layout = reactive({
        ...normalizePrintLayout(options.layout),
        columnIndexes: ((_a = options.layout.columnIndexes) === null || _a === void 0 ? void 0 : _a.slice()) || options.columns.map(column => column.index)
    });
    const state = reactive({ status: 'loading', error: '' });
    let closed = false;
    let pendingFrame = null;
    const close = () => {
        if (closed)
            return;
        closed = true;
        pendingFrame = null;
        render(null, container);
        container.remove();
    };
    const vnode = createVNode(script, {
        layout,
        state,
        columns: options.columns,
        onChange: (values) => {
            var _a;
            if (closed)
                return;
            Object.assign(layout, normalizePrintLayout(values), {
                columnIndexes: ((_a = values.columnIndexes) === null || _a === void 0 ? void 0 : _a.slice()) || layout.columnIndexes
            });
            options.onChange({ ...layout, columnIndexes: layout.columnIndexes.slice() });
        },
        onPrint: () => { if (!closed)
            options.onPrint(); },
        onRetry: () => { if (!closed)
            options.onRetry(); },
        onClose: () => {
            if (closed)
                return;
            close();
            options.onClose();
        }
    });
    document.body.appendChild(container);
    render(vnode, container);
    return {
        mountFrame(iframe) {
            if (closed)
                return;
            pendingFrame = iframe;
            nextTick(() => {
                var _a, _b;
                if (!closed && pendingFrame === iframe) {
                    (_b = (_a = vnode.component) === null || _a === void 0 ? void 0 : _a.proxy) === null || _b === void 0 ? void 0 : _b.attachFrame(iframe);
                }
            });
        },
        setState(status, error = '') {
            if (closed)
                return;
            state.status = status;
            state.error = error;
        },
        close
    };
};

export { createPrintPreview };
