/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

var vue = require('vue');

const _hoisted_1 = { class: "avue-print-preview__body" };
const _hoisted_2 = ["aria-label"];
const _hoisted_3 = { class: "avue-print-preview__pair" };
const _hoisted_4 = { class: "avue-print-preview__hint" };
const _hoisted_5 = { class: "avue-print-preview__workspace" };
const _hoisted_6 = { class: "avue-print-preview__toolbar" };
const _hoisted_7 = { class: "avue-print-preview__paper-label" };
const _hoisted_8 = { class: "avue-print-preview__zoom" };
const _hoisted_9 = ["aria-busy"];
const _hoisted_10 = { class: "avue-print-preview__footer" };
const _hoisted_11 = { class: "avue-print-preview__footer-hint" };
const _hoisted_12 = { class: "avue-print-preview__actions" };

function render(_ctx, _cache, $props, $setup, $data, $options) {
  const _component_el_option = vue.resolveComponent("el-option");
  const _component_el_select = vue.resolveComponent("el-select");
  const _component_el_form_item = vue.resolveComponent("el-form-item");
  const _component_el_radio_button = vue.resolveComponent("el-radio-button");
  const _component_el_radio_group = vue.resolveComponent("el-radio-group");
  const _component_el_input_number = vue.resolveComponent("el-input-number");
  const _component_el_input = vue.resolveComponent("el-input");
  const _component_el_checkbox = vue.resolveComponent("el-checkbox");
  const _component_el_checkbox_group = vue.resolveComponent("el-checkbox-group");
  const _component_el_form = vue.resolveComponent("el-form");
  const _component_el_button = vue.resolveComponent("el-button");
  const _component_el_dialog = vue.resolveComponent("el-dialog");

  return (vue.openBlock(), vue.createBlock(_component_el_dialog, {
    class: "avue-print-preview",
    "model-value": true,
    title: _ctx.t('title'),
    width: "min(1200px, 96vw)",
    top: "4vh",
    "append-to-body": "",
    "close-on-click-modal": false,
    "close-on-press-escape": !_ctx.printing,
    "show-close": !_ctx.printing,
    "onUpdate:modelValue": _ctx.handleVisible,
    onOpened: _ctx.onOpened
  }, {
    footer: vue.withCtx(() => [
      vue.createElementVNode("div", _hoisted_10, [
        vue.createElementVNode("span", _hoisted_11, vue.toDisplayString(_ctx.t('confirm')), 1 /* TEXT */),
        vue.createElementVNode("div", _hoisted_12, [
          vue.createVNode(_component_el_button, {
            disabled: _ctx.printing,
            onClick: _cache[9] || (_cache[9] = $event => (_ctx.$emit('close')))
          }, {
            default: vue.withCtx(() => [
              vue.createTextVNode(vue.toDisplayString(_ctx.t('close')), 1 /* TEXT */)
            ]),
            _: 1 /* STABLE */
          }, 8 /* PROPS */, ["disabled"]),
          vue.createVNode(_component_el_button, {
            type: "primary",
            loading: _ctx.printing,
            disabled: _ctx.state.status !== 'ready',
            onClick: _cache[10] || (_cache[10] = $event => (_ctx.$emit('print')))
          }, {
            default: vue.withCtx(() => [
              vue.createTextVNode(vue.toDisplayString(_ctx.t('print')), 1 /* TEXT */)
            ]),
            _: 1 /* STABLE */
          }, 8 /* PROPS */, ["loading", "disabled"])
        ])
      ])
    ]),
    default: vue.withCtx(() => [
      vue.createElementVNode("div", _hoisted_1, [
        vue.createElementVNode("aside", {
          class: "avue-print-preview__settings",
          "aria-label": _ctx.t('title')
        }, [
          vue.createVNode(_component_el_form, {
            "label-position": "top",
            size: "default",
            disabled: _ctx.printing
          }, {
            default: vue.withCtx(() => [
              vue.createVNode(_component_el_form_item, {
                label: _ctx.t('paper')
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_select, {
                    "model-value": _ctx.layout.paperSize,
                    "onUpdate:modelValue": _cache[0] || (_cache[0] = $event => (_ctx.change('paperSize', $event)))
                  }, {
                    default: vue.withCtx(() => [
                      (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(_ctx.papers, (paper) => {
                        return (vue.openBlock(), vue.createBlock(_component_el_option, {
                          key: paper,
                          label: paper,
                          value: paper
                        }, null, 8 /* PROPS */, ["label", "value"]))
                      }), 128 /* KEYED_FRAGMENT */))
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["model-value"])
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["label"]),
              vue.createVNode(_component_el_form_item, {
                label: _ctx.t('orientation')
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_radio_group, {
                    "model-value": _ctx.layout.orientation,
                    "onUpdate:modelValue": _cache[1] || (_cache[1] = $event => (_ctx.change('orientation', $event)))
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_radio_button, { label: "portrait" }, {
                        default: vue.withCtx(() => [
                          vue.createTextVNode(vue.toDisplayString(_ctx.t('portrait')), 1 /* TEXT */)
                        ]),
                        _: 1 /* STABLE */
                      }),
                      vue.createVNode(_component_el_radio_button, { label: "landscape" }, {
                        default: vue.withCtx(() => [
                          vue.createTextVNode(vue.toDisplayString(_ctx.t('landscape')), 1 /* TEXT */)
                        ]),
                        _: 1 /* STABLE */
                      })
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["model-value"])
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["label"]),
              vue.createElementVNode("div", _hoisted_3, [
                vue.createVNode(_component_el_form_item, {
                  label: _ctx.t('margin')
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_input_number, {
                      "model-value": _ctx.layout.margin,
                      min: 0,
                      max: 40,
                      "controls-position": "right",
                      "onUpdate:modelValue": _cache[2] || (_cache[2] = $event => (_ctx.change('margin', $event)))
                    }, null, 8 /* PROPS */, ["model-value"])
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["label"]),
                vue.createVNode(_component_el_form_item, {
                  label: _ctx.t('fontSize')
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_input_number, {
                      "model-value": _ctx.layout.fontSize,
                      min: 8,
                      max: 24,
                      "controls-position": "right",
                      "onUpdate:modelValue": _cache[3] || (_cache[3] = $event => (_ctx.change('fontSize', $event)))
                    }, null, 8 /* PROPS */, ["model-value"])
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["label"])
              ]),
              vue.createVNode(_component_el_form_item, {
                label: _ctx.t('documentTitle')
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_input, {
                    "model-value": _ctx.layout.title,
                    disabled: !_ctx.layout.showTitle,
                    maxlength: "200",
                    clearable: "",
                    "onUpdate:modelValue": _cache[4] || (_cache[4] = $event => (_ctx.change('title', $event)))
                  }, null, 8 /* PROPS */, ["model-value", "disabled"])
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["label"]),
              vue.createVNode(_component_el_form_item, { class: "avue-print-preview__title-toggle" }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_checkbox, {
                    "model-value": _ctx.layout.showTitle,
                    "onUpdate:modelValue": _cache[5] || (_cache[5] = $event => (_ctx.change('showTitle', $event)))
                  }, {
                    default: vue.withCtx(() => [
                      vue.createTextVNode(vue.toDisplayString(_ctx.t('showTitle')), 1 /* TEXT */)
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["model-value"])
                ]),
                _: 1 /* STABLE */
              }),
              (_ctx.columns.length)
                ? (vue.openBlock(), vue.createBlock(_component_el_form_item, {
                    key: 0,
                    label: _ctx.t('columns'),
                    class: "avue-print-preview__column-item"
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_checkbox_group, {
                        "model-value": _ctx.layout.columnIndexes,
                        class: "avue-print-preview__columns",
                        "onUpdate:modelValue": _cache[6] || (_cache[6] = $event => (_ctx.change('columnIndexes', $event)))
                      }, {
                        default: vue.withCtx(() => [
                          (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(_ctx.columns, (column) => {
                            return (vue.openBlock(), vue.createBlock(_component_el_checkbox, {
                              key: column.index,
                              label: column.index,
                              disabled: _ctx.layout.columnIndexes.length === 1 && _ctx.layout.columnIndexes.includes(column.index)
                            }, {
                              default: vue.withCtx(() => [
                                vue.createTextVNode(vue.toDisplayString(column.label), 1 /* TEXT */)
                              ]),
                              _: 2 /* DYNAMIC */
                            }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["label", "disabled"]))
                          }), 128 /* KEYED_FRAGMENT */))
                        ]),
                        _: 1 /* STABLE */
                      }, 8 /* PROPS */, ["model-value"])
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["label"]))
                : vue.createCommentVNode("v-if", true)
            ]),
            _: 1 /* STABLE */
          }, 8 /* PROPS */, ["disabled"]),
          vue.createElementVNode("p", _hoisted_4, vue.toDisplayString(_ctx.t('hint')), 1 /* TEXT */)
        ], 8 /* PROPS */, _hoisted_2),
        vue.createElementVNode("section", _hoisted_5, [
          vue.createElementVNode("div", _hoisted_6, [
            vue.createElementVNode("span", _hoisted_7, vue.toDisplayString(_ctx.layout.paperSize) + " · " + vue.toDisplayString(_ctx.t(_ctx.layout.orientation)), 1 /* TEXT */),
            vue.createElementVNode("div", _hoisted_8, [
              vue.createElementVNode("span", null, vue.toDisplayString(_ctx.t('zoom')), 1 /* TEXT */),
              vue.createVNode(_component_el_select, {
                modelValue: _ctx.zoom,
                "onUpdate:modelValue": _cache[7] || (_cache[7] = $event => ((_ctx.zoom) = $event)),
                size: "small",
                "aria-label": _ctx.t('zoom'),
                disabled: _ctx.printing,
                onChange: _ctx.updateScale
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_option, {
                    label: _ctx.t('fit'),
                    value: "fit"
                  }, null, 8 /* PROPS */, ["label"]),
                  (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(_ctx.zoomLevels, (value) => {
                    return (vue.openBlock(), vue.createBlock(_component_el_option, {
                      key: value,
                      label: `${value}%`,
                      value: value
                    }, null, 8 /* PROPS */, ["label", "value"]))
                  }), 128 /* KEYED_FRAGMENT */))
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["modelValue", "aria-label", "disabled", "onChange"])
            ])
          ]),
          vue.createElementVNode("div", {
            ref: "viewport",
            class: "avue-print-preview__viewport",
            "aria-busy": _ctx.state.status === 'loading'
          }, [
            vue.createElementVNode("div", {
              class: "avue-print-preview__sheet",
              style: vue.normalizeStyle(_ctx.sheetStyle)
            }, [
              vue.createElementVNode("div", {
                ref: "frameHost",
                class: "avue-print-preview__frame-host",
                style: vue.normalizeStyle(_ctx.frameStyle)
              }, null, 4 /* STYLE */)
            ], 4 /* STYLE */),
            (_ctx.state.status === 'loading' || _ctx.state.status === 'error')
              ? (vue.openBlock(), vue.createElementBlock("div", {
                  key: 0,
                  class: vue.normalizeClass(["avue-print-preview__status", { 'avue-print-preview__status--error': _ctx.state.status === 'error' }]),
                  role: "status"
                }, [
                  (_ctx.state.status === 'error')
                    ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 0 }, [
                        vue.createElementVNode("p", null, vue.toDisplayString(_ctx.state.error), 1 /* TEXT */),
                        vue.createVNode(_component_el_button, {
                          type: "primary",
                          plain: "",
                          onClick: _cache[8] || (_cache[8] = $event => (_ctx.$emit('retry')))
                        }, {
                          default: vue.withCtx(() => [
                            vue.createTextVNode(vue.toDisplayString(_ctx.t('retry')), 1 /* TEXT */)
                          ]),
                          _: 1 /* STABLE */
                        })
                      ], 64 /* STABLE_FRAGMENT */))
                    : (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 1 }, [
                        _cache[11] || (_cache[11] = vue.createElementVNode("span", {
                          class: "avue-print-preview__spinner",
                          "aria-hidden": "true"
                        }, null, -1 /* HOISTED */)),
                        vue.createElementVNode("p", null, vue.toDisplayString(_ctx.t('loading')), 1 /* TEXT */)
                      ], 64 /* STABLE_FRAGMENT */))
                ], 2 /* CLASS */))
              : vue.createCommentVNode("v-if", true)
          ], 8 /* PROPS */, _hoisted_9)
        ])
      ])
    ]),
    _: 1 /* STABLE */
  }, 8 /* PROPS */, ["title", "close-on-press-escape", "show-close", "onUpdate:modelValue", "onOpened"]))
}

exports.render = render;
