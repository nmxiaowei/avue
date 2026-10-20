/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_utils_print = require('../../utils/print.js');
var src_plugin_print_preview = require('./preview.js');

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
class PrintInstance {
    constructor(dom, options = {}) {
        var _a, _b, _c, _d, _e, _f;
        this.iframe = null;
        this.state = 'loading';
        this.sourceHeadingTitle = '';
        this.preview = null;
        this.revision = 0;
        this.readyNotified = false;
        this.options = { noPrint: '.no-print', timeout: 15000, preview: true, ...options };
        const element = typeof dom === 'string' ? document.querySelector(dom)
            : dom instanceof HTMLElement ? dom : dom === null || dom === void 0 ? void 0 : dom.$el;
        if (!(element instanceof HTMLElement))
            throw new TypeError('未找到可打印的 DOM 节点。');
        this.dom = element;
        this.columns = src_utils_print.getTablePrintColumns(element, this.options);
        this.table = this.columns.length > 0 || !!((_a = element.matches) === null || _a === void 0 ? void 0 : _a.call(element, '.el-table')) || !!element.querySelector('.el-table');
        const sourceHeading = element.querySelector('h1, h2, h3, h4, h5, h6');
        const heading = sourceHeading || ((_b = element.closest('.avue-crud')) === null || _b === void 0 ? void 0 : _b.querySelector('h1, h2, h3, h4, h5, h6'));
        if (options.title === undefined)
            this.sourceHeadingTitle = ((_c = sourceHeading === null || sourceHeading === void 0 ? void 0 : sourceHeading.textContent) === null || _c === void 0 ? void 0 : _c.trim()) || '';
        this.layout = src_utils_print.normalizePrintLayout({ ...this.options, title: (_f = (_d = options.title) !== null && _d !== void 0 ? _d : (_e = heading === null || heading === void 0 ? void 0 : heading.textContent) === null || _e === void 0 ? void 0 : _e.trim()) !== null && _f !== void 0 ? _f : '' });
        this.options = { ...this.options, ...this.layout };
        if (this.columns.length && !Array.isArray(options.columnIndexes))
            this.options.columnIndexes = this.columns.map(column => column.index);
        this.snapshot = element.cloneNode(true);
        this.syncFormState(element, this.snapshot);
        if (this.options.preview !== false) {
            this.preview = src_plugin_print_preview.createPrintPreview({
                layout: { ...this.layout, columnIndexes: this.options.columnIndexes },
                columns: this.columns,
                onChange: values => this.updateLayout(values),
                onPrint: () => this.print(),
                onClose: () => this.close(),
                onRetry: () => this.load(),
            });
        }
        this.load();
    }
    setState(state, error = '') {
        var _a;
        this.state = state;
        (_a = this.preview) === null || _a === void 0 ? void 0 : _a.setState(state, error);
    }
    isState(state) { return this.state === state; }
    notifyError(error) {
        const normalized = error instanceof Error ? error : new Error(String(error || '打印失败。'));
        try {
            if (typeof this.options.onError === 'function')
                this.options.onError(normalized);
            else
                console.error(normalized);
        }
        catch (callbackError) {
            console.error(callbackError);
        }
        return normalized;
    }
    fail(error) {
        if (this.state === 'closed')
            return;
        this.cancelLoading();
        const normalized = this.notifyError(error);
        if (this.state === 'closed')
            return;
        this.setState('error', normalized.message);
        if (this.options.preview === false)
            this.close();
    }
    cancelLoading() {
        var _a;
        window.clearTimeout(this.loadingTimer);
        (_a = this.stopAssets) === null || _a === void 0 ? void 0 : _a.call(this);
        this.stopAssets = undefined;
        if (this.iframe) {
            this.iframe.onload = null;
            this.iframe.onerror = null;
        }
    }
    updateLayout(values) {
        if (this.state === 'closed' || this.state === 'printing')
            return;
        this.layout = src_utils_print.normalizePrintLayout({ ...this.layout, ...values });
        this.options = { ...this.options, ...this.layout };
        if (Array.isArray(values.columnIndexes))
            this.options.columnIndexes = [...values.columnIndexes];
        ++this.revision;
        this.cancelLoading();
        this.setState('loading');
        window.clearTimeout(this.updateTimer);
        this.updateTimer = window.setTimeout(() => this.load(), 180);
    }
    load() {
        if (this.state === 'closed' || this.state === 'printing')
            return;
        window.clearTimeout(this.updateTimer);
        const revision = ++this.revision;
        this.cancelLoading();
        this.setState('loading');
        try {
            const content = src_utils_print.buildTablePrintHtml(this.snapshot, this.options);
            if (this.table && !content)
                throw new Error('请至少选择一列打印内容。');
            this.writeIframe(content || this.getDocumentHtml(), revision);
        }
        catch (error) {
            this.fail(error);
        }
    }
    syncFormState(source, clone) {
        const originals = [source, ...Array.from(source.querySelectorAll('input, textarea, select'))];
        const copies = [clone, ...Array.from(clone.querySelectorAll('input, textarea, select'))];
        originals.forEach((field, index) => {
            const target = copies[index];
            if (field instanceof HTMLInputElement && target instanceof HTMLInputElement) {
                target.value = field.value;
                target.setAttribute('value', field.value);
                target.checked = field.checked;
                if (field.checked)
                    target.setAttribute('checked', '');
                else
                    target.removeAttribute('checked');
            }
            else if (field instanceof HTMLTextAreaElement && target instanceof HTMLTextAreaElement) {
                target.value = field.value;
                target.textContent = field.value;
            }
            else if (field instanceof HTMLSelectElement && target instanceof HTMLSelectElement) {
                Array.from(target.options).forEach((option, position) => {
                    var _a;
                    option.selected = !!((_a = field.options[position]) === null || _a === void 0 ? void 0 : _a.selected);
                    if (option.selected)
                        option.setAttribute('selected', '');
                    else
                        option.removeAttribute('selected');
                });
            }
        });
    }
    getDocumentHtml() {
        var _a;
        const clone = this.snapshot.cloneNode(true);
        const noPrint = this.options.noPrint;
        if (noPrint) {
            try {
                clone.querySelectorAll(noPrint).forEach(node => node.remove());
            }
            catch ( /* Keep valid print content. */_b) { /* Keep valid print content. */ }
        }
        clone.querySelectorAll('script, noscript, style, [data-print-ignore="true"]').forEach(node => node.remove());
        [clone, ...Array.from(clone.querySelectorAll('*'))].forEach(node => {
            Array.from(node.attributes).filter(attribute => attribute.name.toLowerCase().startsWith('on'))
                .forEach(attribute => node.removeAttribute(attribute.name));
            if (node.tagName.toLowerCase() === 'img')
                node.setAttribute('loading', 'eager');
        });
        if (this.sourceHeadingTitle && this.layout.showTitle && this.layout.title === this.sourceHeadingTitle) {
            const heading = clone.querySelector('h1, h2, h3, h4, h5, h6');
            if (((_a = heading === null || heading === void 0 ? void 0 : heading.textContent) === null || _a === void 0 ? void 0 : _a.trim()) === this.sourceHeadingTitle)
                heading.remove();
        }
        const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]')).map(node => node.outerHTML).join('');
        const title = this.layout.showTitle && this.layout.title
            ? `<h1 class="avue-print__title">${escapeHtml(this.layout.title)}</h1>` : '';
        return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><base href="${escapeHtml(document.baseURI)}"><title>${escapeHtml(this.options.documentTitle || this.layout.title || document.title || '打印预览')}</title>${styles}<style>
      ${src_utils_print.getPrintLayoutCss(this.layout)}
      ${noPrint || '.no-print'}{display:none !important;}
      .avue-print-root{max-width:100%;box-sizing:border-box;}
      .avue-print__content{--el-font-size-base:${this.layout.fontSize}px;--el-font-size-small:${this.layout.fontSize}px;}
      .avue-print__content input,.avue-print__content textarea,.avue-print__content select{font:inherit;}
      @media print{.avue-print-root{margin:0 !important;}}
    </style></head><body><main class="avue-print__content">${title}<div class="avue-print-root">${clone.outerHTML}</div></main></body></html>`;
    }
    writeIframe(content, revision) {
        let created = false;
        if (!this.iframe) {
            const iframe = document.createElement('iframe');
            iframe.setAttribute('title', '打印预览');
            iframe.setAttribute('sandbox', 'allow-same-origin allow-modals');
            this.iframe = iframe;
            created = true;
            if (!this.preview) {
                iframe.setAttribute('aria-hidden', 'true');
                iframe.setAttribute('style', 'position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;opacity:0;pointer-events:none;');
            }
        }
        const iframe = this.iframe;
        let started = false;
        const timeout = Number(this.options.timeout);
        this.loadingTimer = window.setTimeout(() => {
            if (revision === this.revision)
                this.fail(new Error('打印内容加载超时。'));
        }, Number.isFinite(timeout) && timeout > 0 ? timeout : 15000);
        iframe.onload = () => {
            if (started || revision !== this.revision || this.state === 'closed')
                return;
            started = true;
            const doc = iframe.contentDocument;
            if (!doc || !iframe.contentWindow) {
                this.fail(new Error('无法创建打印窗口。'));
                return;
            }
            this.stopAssets = this.waitForAssets(doc, () => {
                var _a, _b;
                if (revision !== this.revision || this.state === 'closed')
                    return;
                this.cancelLoading();
                this.setState('ready');
                try {
                    if (!this.readyNotified) {
                        this.readyNotified = true;
                        (_b = (_a = this.options).onReady) === null || _b === void 0 ? void 0 : _b.call(_a);
                    }
                    if (revision !== this.revision || this.state !== 'ready')
                        return;
                    if (this.options.preview === false)
                        this.print();
                }
                catch (error) {
                    this.fail(error);
                }
            });
        };
        iframe.onerror = () => { if (revision === this.revision)
            this.fail(new Error('打印内容加载失败。')); };
        iframe.srcdoc = content;
        if (created) {
            if (this.preview)
                this.preview.mountFrame(iframe);
            else
                document.body.appendChild(iframe);
        }
    }
    waitForAssets(doc, done) {
        var _a;
        let canceled = false;
        const remove = [];
        const loaded = Array.from(doc.images).map(image => new Promise(resolve => {
            image.loading = 'eager';
            if (image.complete) {
                resolve();
                return;
            }
            const settle = () => { image.removeEventListener('load', settle); image.removeEventListener('error', settle); resolve(); };
            image.addEventListener('load', settle);
            image.addEventListener('error', settle);
            remove.push(() => { image.removeEventListener('load', settle); image.removeEventListener('error', settle); });
        }));
        const fonts = Promise.resolve((_a = doc.fonts) === null || _a === void 0 ? void 0 : _a.ready).catch(() => undefined);
        Promise.all([...loaded, fonts]).then(() => { if (!canceled)
            done(); });
        return () => { canceled = true; remove.forEach(stop => stop()); };
    }
    print() {
        var _a, _b, _c, _d;
        if (this.state !== 'ready' || !((_a = this.iframe) === null || _a === void 0 ? void 0 : _a.contentWindow))
            return false;
        const frameWindow = this.iframe.contentWindow;
        this.setState('printing');
        try {
            (_c = (_b = this.options).onBeforePrint) === null || _c === void 0 ? void 0 : _c.call(_b);
            if (!this.isState('printing'))
                return false;
            let finished = false;
            const finish = (nativeEvent) => {
                var _a, _b, _c;
                if (finished || this.state === 'closed')
                    return;
                finished = true;
                (_a = this.stopPrint) === null || _a === void 0 ? void 0 : _a.call(this);
                this.stopPrint = undefined;
                this.setState('ready');
                try {
                    if (nativeEvent)
                        (_c = (_b = this.options).onAfterPrint) === null || _c === void 0 ? void 0 : _c.call(_b);
                }
                catch (error) {
                    this.notifyError(error);
                }
                if (this.options.preview === false)
                    this.close();
            };
            const afterPrint = () => finish(true);
            frameWindow.addEventListener('afterprint', afterPrint);
            this.printTimer = window.setTimeout(() => finish(false), 60000);
            this.stopPrint = () => { window.clearTimeout(this.printTimer); frameWindow.removeEventListener('afterprint', afterPrint); };
            frameWindow.focus();
            frameWindow.print();
            return true;
        }
        catch (error) {
            (_d = this.stopPrint) === null || _d === void 0 ? void 0 : _d.call(this);
            this.stopPrint = undefined;
            this.fail(error);
            return false;
        }
    }
    close() {
        var _a, _b, _c, _d, _e;
        if (this.state === 'closed')
            return;
        ++this.revision;
        this.cancelLoading();
        window.clearTimeout(this.updateTimer);
        (_a = this.stopPrint) === null || _a === void 0 ? void 0 : _a.call(this);
        this.stopPrint = undefined;
        this.setState('closed');
        (_b = this.iframe) === null || _b === void 0 ? void 0 : _b.remove();
        this.iframe = null;
        (_c = this.preview) === null || _c === void 0 ? void 0 : _c.close();
        this.preview = null;
        try {
            (_e = (_d = this.options).onClose) === null || _e === void 0 ? void 0 : _e.call(_d);
        }
        catch (error) {
            console.error(error);
        }
    }
    destroy() { this.close(); }
}
/** 保持函数调用与 new $Print(dom, options) 两种历史调用方式。 */
function Print(dom, options = {}) { return new PrintInstance(dom, options); }

exports.default = Print;
