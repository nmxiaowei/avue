/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import { resolveComponent, openBlock, createElementBlock, createVNode, withCtx, createElementVNode, toDisplayString, Fragment, renderList, createBlock, withKeys, createTextVNode, createCommentVNode } from 'vue';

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
  const _component_el_button = resolveComponent("el-button");
  const _component_el_option = resolveComponent("el-option");
  const _component_el_select = resolveComponent("el-select");
  const _component_el_input = resolveComponent("el-input");
  const _component_el_popover = resolveComponent("el-popover");

  return (openBlock(), createElementBlock("div", _hoisted_1, [
    createVNode(_component_el_popover, {
      placement: "bottom-end",
      trigger: "click",
      width: _ctx.crud.isMobile ? 'calc(100vw - 24px)' : 340,
      "popper-options": { modifiers: [{ name: 'preventOverflow', options: { padding: 12 } }] },
      "popper-class": "avue-query-views__popover"
    }, {
      reference: withCtx(() => [
        createVNode(_component_el_button, {
          size: _ctx.crud.size,
          icon: _ctx.crud.getBtnIcon('queryViewBtn'),
          circle: "",
          title: _ctx.t('crud.queryView.title'),
          "aria-label": _ctx.t('crud.queryView.title')
        }, null, 8 /* PROPS */, ["size", "icon", "title", "aria-label"])
      ]),
      default: withCtx(() => [
        createElementVNode("div", _hoisted_2, [
          createElementVNode("strong", _hoisted_3, toDisplayString(_ctx.t('crud.queryView.title')), 1 /* TEXT */),
          createVNode(_component_el_select, {
            "model-value": _ctx.crud.activeQueryViewId || undefined,
            placeholder: _ctx.t('crud.queryView.select'),
            "aria-label": _ctx.t('crud.queryView.select'),
            size: _ctx.crud.size,
            loading: _ctx.crud.queryViewLoading,
            disabled: _ctx.busy,
            class: "avue-query-views__select",
            onChange: _ctx.crud.applyQueryView
          }, {
            default: withCtx(() => [
              (openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.crud.queryViews, (view) => {
                return (openBlock(), createBlock(_component_el_option, {
                  key: view.id,
                  label: view.name,
                  value: view.id
                }, null, 8 /* PROPS */, ["label", "value"]))
              }), 128 /* KEYED_FRAGMENT */))
            ]),
            _: 1 /* STABLE */
          }, 8 /* PROPS */, ["model-value", "placeholder", "aria-label", "size", "loading", "disabled", "onChange"]),
          createVNode(_component_el_input, {
            modelValue: _ctx.name,
            "onUpdate:modelValue": _cache[0] || (_cache[0] = $event => ((_ctx.name) = $event)),
            placeholder: _ctx.t('crud.queryView.name'),
            "aria-label": _ctx.t('crud.queryView.name'),
            size: _ctx.crud.size,
            disabled: _ctx.busy,
            onKeyup: withKeys(_ctx.saveNew, ["enter"])
          }, null, 8 /* PROPS */, ["modelValue", "placeholder", "aria-label", "size", "disabled", "onKeyup"]),
          createElementVNode("div", _hoisted_4, [
            createVNode(_component_el_button, {
              type: "primary",
              size: _ctx.crud.size,
              disabled: _ctx.busy,
              class: "avue-query-views__save",
              onClick: _ctx.saveNew
            }, {
              default: withCtx(() => [
                createTextVNode(toDisplayString(_ctx.t('crud.queryView.saveNew')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled", "onClick"]),
            createVNode(_component_el_button, {
              size: _ctx.crud.size,
              disabled: _ctx.busy || !_ctx.active,
              onClick: _ctx.saveCurrent
            }, {
              default: withCtx(() => [
                createTextVNode(toDisplayString(_ctx.t('crud.queryView.update')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled", "onClick"]),
            createVNode(_component_el_button, {
              size: _ctx.crud.size,
              disabled: _ctx.busy || !_ctx.active,
              onClick: _ctx.rename
            }, {
              default: withCtx(() => [
                createTextVNode(toDisplayString(_ctx.t('crud.queryView.rename')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled", "onClick"])
          ]),
          createElementVNode("div", _hoisted_5, [
            createVNode(_component_el_button, {
              type: "danger",
              text: "",
              size: _ctx.crud.size,
              disabled: _ctx.busy || !_ctx.active,
              onClick: _cache[1] || (_cache[1] = $event => (_ctx.crud.removeQueryView(_ctx.active.id)))
            }, {
              default: withCtx(() => [
                createTextVNode(toDisplayString(_ctx.t('crud.queryView.remove')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled"]),
            createVNode(_component_el_button, {
              text: "",
              size: _ctx.crud.size,
              disabled: _ctx.busy,
              onClick: _cache[2] || (_cache[2] = $event => (_ctx.crud.resetQueryView()))
            }, {
              default: withCtx(() => [
                createTextVNode(toDisplayString(_ctx.t('crud.queryView.reset')), 1 /* TEXT */)
              ]),
              _: 1 /* STABLE */
            }, 8 /* PROPS */, ["size", "disabled"])
          ]),
          (_ctx.crud.queryViewError)
            ? (openBlock(), createElementBlock("span", _hoisted_6, [
                createTextVNode(toDisplayString(_ctx.t(`crud.queryView.${_ctx.crud.queryViewError}`)) + " ", 1 /* TEXT */),
                (['loadFailed', 'invalidCache', 'storageUnavailable'].includes(_ctx.crud.queryViewError))
                  ? (openBlock(), createBlock(_component_el_button, {
                      key: 0,
                      link: "",
                      disabled: _ctx.busy,
                      onClick: _cache[3] || (_cache[3] = $event => (_ctx.crud.reloadQueryViews()))
                    }, {
                      default: withCtx(() => [
                        createTextVNode(toDisplayString(_ctx.t('crud.queryView.retry')), 1 /* TEXT */)
                      ]),
                      _: 1 /* STABLE */
                    }, 8 /* PROPS */, ["disabled"]))
                  : createCommentVNode("v-if", true)
              ]))
            : createCommentVNode("v-if", true)
        ])
      ]),
      _: 1 /* STABLE */
    }, 8 /* PROPS */, ["width"])
  ]))
}

export { render };
