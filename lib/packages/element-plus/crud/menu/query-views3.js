/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

var vue = require('vue');

const _hoisted_1 = { class: "avue-query-views" };
const _hoisted_2 = { class: "avue-query-views__editor" };
const _hoisted_3 = { class: "avue-query-views__title" };
const _hoisted_4 = { class: "avue-query-views__actions" };
const _hoisted_5 = { class: "avue-query-views__actions avue-query-views__actions--footer" };
const _hoisted_6 = {
  key: 0,
  class: "avue-query-views__status",
  role: "status"
};

function render(_ctx, _cache, $props, $setup, $data, $options) {
  const _component_el_button = vue.resolveComponent("el-button");
  const _component_el_option = vue.resolveComponent("el-option");
  const _component_el_select = vue.resolveComponent("el-select");
  const _component_el_input = vue.resolveComponent("el-input");
  const _component_el_popover = vue.resolveComponent("el-popover");

  return (vue.openBlock(), vue.createElementBlock("div", _hoisted_1, [
    vue.createVNode(_component_el_popover, {
      placement: "bottom-end",
      trigger: "click",
      width: _ctx.crud.isMobile ? 'calc(100vw - 24px)' : 340,
      "popper-options": { modifiers: [{ name: 'preventOverflow', options: { padding: 12 } }] },
      "popper-class": "avue-query-views__popover"
    }, {
      reference: vue.withCtx(() => [
        vue.createVNode(_component_el_button, {
          size: _ctx.crud.size,
          icon: _ctx.crud.getBtnIcon('queryViewBtn'),
          circle: "",
          title: _ctx.t('crud.queryView.title'),
          "aria-label": _ctx.t('crud.queryView.title')
        }, null, 8 /* PROPS */, ["size", "icon", "title", "aria-label"])
      ]),
      default: vue.withCtx(() => [
        vue.createElementVNode("div", _hoisted_2, [
          vue.createElementVNode("strong", _hoisted_3, vue.toDisplayString(_ctx.t('crud.queryView.title')), 1 /* TEXT */),
          vue.createVNode(_component_el_select, {
            "model-value": _ctx.crud.activeQueryViewId || undefined,
            placeholder: _ctx.t('crud.queryView.select'),
            "aria-label": _ctx.t('crud.queryView.select'),
            size: _ctx.crud.size,
            loading: _ctx.crud.queryViewLoading,
            disabled: _ctx.busy,
            class: "avue-query-views__select",
            onChange: _ctx.crud.applyQueryView
          }, {
            default: vue.withCtx(() => [
              (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(_ctx.crud.queryViews, (view) => {
                return (vue.openBlock(), vue.createBlock(_component_el_option, {
                  key: view.id,
                  label: view.name,
                  value: view.id
                }, null, 8 /* PROPS */, ["label", "value"]))
              }), 128 /* KEYED_FRAGMENT */))
            ]),
            _: 1 /* STABLE */
          }, 8 /* PROPS */, ["model-value", "placeholder", "aria-label", "size", "loading", "disabled", "onChange"]),
          vue.createVNode(_component_el_input, {
            modelValue: _ctx.name,
            "onUpdate:modelValue": _cache[0] || (_cache[0] = $event => ((_ctx.name) = $event)),
            placeholder: _ctx.t('crud.queryView.name'),
            "aria-label": _ctx.t('crud.queryView.name'),
            size: _ctx.crud.size,
            disabled: _ctx.busy,
            onKeyup: vue.withKeys(_ctx.saveNew, ["enter"])
          }, null, 8 /* PROPS */, ["modelValue", "placeholder", "aria-label", "size", "disabled", "onKeyup"]),
          vue.createElementVNode("div", _hoisted_4, [
            vue.createVNode(_component_el_button, {
              type: "primary",
              size: _ctx.crud.size,
              disabled: _ctx.busy,
              class: "avue-query-views__save",
              onClick: _ctx.saveNew
            }, {
              default: vue.withCtx(() => [
                vue.createTextVNode(vue.toDisplayString(_ctx.t('crud.queryView.saveNew')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled", "onClick"]),
            vue.createVNode(_component_el_button, {
              size: _ctx.crud.size,
              disabled: _ctx.busy || !_ctx.active,
              onClick: _ctx.saveCurrent
            }, {
              default: vue.withCtx(() => [
                vue.createTextVNode(vue.toDisplayString(_ctx.t('crud.queryView.update')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled", "onClick"]),
            vue.createVNode(_component_el_button, {
              size: _ctx.crud.size,
              disabled: _ctx.busy || !_ctx.active,
              onClick: _ctx.rename
            }, {
              default: vue.withCtx(() => [
                vue.createTextVNode(vue.toDisplayString(_ctx.t('crud.queryView.rename')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled", "onClick"])
          ]),
          vue.createElementVNode("div", _hoisted_5, [
            vue.createVNode(_component_el_button, {
              type: "danger",
              text: "",
              size: _ctx.crud.size,
              disabled: _ctx.busy || !_ctx.active,
              onClick: _cache[1] || (_cache[1] = $event => (_ctx.crud.removeQueryView(_ctx.active.id)))
            }, {
              default: vue.withCtx(() => [
                vue.createTextVNode(vue.toDisplayString(_ctx.t('crud.queryView.remove')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled"]),
            vue.createVNode(_component_el_button, {
              text: "",
              size: _ctx.crud.size,
              disabled: _ctx.busy,
              onClick: _cache[2] || (_cache[2] = $event => (_ctx.crud.resetQueryView()))
            }, {
              default: vue.withCtx(() => [
                vue.createTextVNode(vue.toDisplayString(_ctx.t('crud.queryView.reset')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled"])
          ]),
          (_ctx.crud.queryViewError)
            ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_6, [
                vue.createTextVNode(vue.toDisplayString(_ctx.t(`crud.queryView.${_ctx.crud.queryViewError}`)) + " ", 1 /* TEXT */),
                (['loadFailed', 'invalidCache', 'storageUnavailable'].includes(_ctx.crud.queryViewError))
                  ? (vue.openBlock(), vue.createBlock(_component_el_button, {
                      key: 0,
                      link: "",
                      disabled: _ctx.busy,
                      onClick: _cache[3] || (_cache[3] = $event => (_ctx.crud.reloadQueryViews()))
                    }, {
                      default: vue.withCtx(() => [
                        vue.createTextVNode(vue.toDisplayString(_ctx.t('crud.queryView.retry')), 1 /* TEXT */)
                      ]),
                      _: 1 /* STABLE */
                    }, 8 /* PROPS */, ["disabled"]))
                  : vue.createCommentVNode("v-if", true)
              ]))
            : vue.createCommentVNode("v-if", true)
        ])
      ]),
      _: 1 /* STABLE */
    }, 8 /* PROPS */, ["width"])
  ]))
}

exports.render = render;
