/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import { resolveComponent, openBlock, createElementBlock, normalizeClass, createVNode, withCtx, createElementVNode, createCommentVNode, createBlock, createTextVNode, toDisplayString } from 'vue';

const _hoisted_1 = { key: 0 };
const _hoisted_2 = ["id"];
const _hoisted_3 = ["id"];
const _hoisted_4 = { class: "avue-dialog__footer" };

function render(_ctx, _cache, $props, $setup, $data, $options) {
  const _component_el_input = resolveComponent("el-input");
  const _component_el_button = resolveComponent("el-button");
  const _component_el_dialog = resolveComponent("el-dialog");

  return (openBlock(), createElementBlock("div", {
    class: normalizeClass(_ctx.b())
  }, [
    createVNode(_component_el_input, {
      "prefix-icon": _ctx.prefixIcon,
      "suffix-icon": _ctx.suffixIcon,
      size: _ctx.size,
      onClear: _ctx.handleClear,
      clearable: _ctx.clearableVal,
      rows: _ctx.rows,
      autosize: { minRows: _ctx.minRows, maxRows: _ctx.maxRows },
      disabled: _ctx.disabled,
      ref: "main",
      "model-value": _ctx.address,
      onFocus: _ctx.handleShow,
      onClick: _ctx.handleClick,
      placeholder: _ctx.placeholder
    }, null, 8 /* PROPS */, ["prefix-icon", "suffix-icon", "size", "onClear", "clearable", "rows", "autosize", "disabled", "model-value", "onFocus", "onClick", "placeholder"]),
    (_ctx.box)
      ? (openBlock(), createElementBlock("div", _hoisted_1, [
          createVNode(_component_el_dialog, {
            class: "avue-dialog",
            width: _ctx.dialogWidth,
            "before-close": _ctx.beforeClose,
            "append-to-body": _ctx.$AVUE.appendToBody,
            "lock-scroll": "",
            title: _ctx.placeholder,
            onClose: _ctx.handleClose,
            modelValue: _ctx.box,
            "onUpdate:modelValue": _cache[1] || (_cache[1] = $event => ((_ctx.box) = $event))
          }, {
            default: withCtx(() => [
              (_ctx.box)
                ? (openBlock(), createElementBlock("div", {
                    key: 0,
                    class: normalizeClass(_ctx.b('content'))
                  }, [
                    createVNode(_component_el_input, {
                      class: normalizeClass(_ctx.b('content-input')),
                      id: _ctx.mapInputId,
                      size: _ctx.size,
                      onClear: _ctx.clear,
                      readonly: _ctx.disabled,
                      modelValue: _ctx.formattedAddress,
                      "onUpdate:modelValue": _cache[0] || (_cache[0] = $event => ((_ctx.formattedAddress) = $event)),
                      clearable: "",
                      placeholder: _ctx.t('map.searchPlaceholder')
                    }, null, 8 /* PROPS */, ["class", "id", "size", "onClear", "readonly", "modelValue", "placeholder"]),
                    createElementVNode("div", {
                      class: normalizeClass(_ctx.b('content-box'))
                    }, [
                      createElementVNode("div", {
                        id: _ctx.mapContainerId,
                        class: normalizeClass(_ctx.b('content-container')),
                        tabindex: "0"
                      }, null, 10 /* CLASS, PROPS */, _hoisted_2),
                      createElementVNode("div", {
                        id: _ctx.mapResultId,
                        class: normalizeClass(_ctx.b('content-result'))
                      }, null, 10 /* CLASS, PROPS */, _hoisted_3)
                    ], 2 /* CLASS */)
                  ], 2 /* CLASS */))
                : createCommentVNode("v-if", true),
              createElementVNode("span", _hoisted_4, [
                (!(_ctx.disabled || _ctx.readonly))
                  ? (openBlock(), createBlock(_component_el_button, {
                      key: 0,
                      type: "primary",
                      size: _ctx.size,
                      icon: "el-icon-check",
                      onClick: _ctx.handleSubmit
                    }, {
                      default: withCtx(() => [
                        createTextVNode(toDisplayString(_ctx.t("common.submitBtn")), 1 /* TEXT */)
                      ]),
                      _: 1 /* STABLE */
                    }, 8 /* PROPS */, ["size", "onClick"]))
                  : createCommentVNode("v-if", true)
              ])
            ]),
            _: 1 /* STABLE */
          }, 8 /* PROPS */, ["width", "before-close", "append-to-body", "title", "onClose", "modelValue"])
        ]))
      : createCommentVNode("v-if", true)
  ], 2 /* CLASS */))
}

export { render };
