/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
import { resolveComponent, openBlock, createBlock, withCtx, createElementVNode, createElementBlock, toDisplayString, createVNode, createCommentVNode, createTextVNode, Fragment, renderList } from 'vue';

const _hoisted_1 = { class: "avue-crud-import" };
const _hoisted_2 = {
  key: 0,
  class: "avue-crud-import__step",
  role: "status"
};
const _hoisted_3 = {
  key: 4,
  class: "avue-crud-import__upload"
};
const _hoisted_4 = { key: 0 };
const _hoisted_5 = { key: 1 };
const _hoisted_6 = { key: 6 };

function render(_ctx, _cache, $props, $setup, $data, $options) {
  const _component_el_step = resolveComponent("el-step");
  const _component_el_steps = resolveComponent("el-steps");
  const _component_el_alert = resolveComponent("el-alert");
  const _component_el_button = resolveComponent("el-button");
  const _component_el_upload = resolveComponent("el-upload");
  const _component_el_table_column = resolveComponent("el-table-column");
  const _component_el_option = resolveComponent("el-option");
  const _component_el_select = resolveComponent("el-select");
  const _component_el_table = resolveComponent("el-table");
  const _component_el_checkbox = resolveComponent("el-checkbox");
  const _component_el_tag = resolveComponent("el-tag");
  const _component_el_pagination = resolveComponent("el-pagination");
  const _component_el_dialog = resolveComponent("el-dialog");

  return ($data.visible)
    ? (openBlock(), createBlock(_component_el_dialog, {
        key: 0,
        modelValue: $data.visible,
        "onUpdate:modelValue": _cache[4] || (_cache[4] = $event => (($data.visible) = $event)),
        title: _ctx.t('crud.import.title'),
        width: $options.crud.isMobile ? '96%' : '80%',
        "append-to-body": _ctx.$AVUE.appendToBody,
        "before-close": $options.handleClose,
        "close-on-click-modal": false
      }, {
        footer: withCtx(() => [
          createVNode(_component_el_button, {
            onClick: _cache[2] || (_cache[2] = $event => ($options.handleClose()))
          }, {
            default: withCtx(() => [
              createTextVNode(toDisplayString(_ctx.t('crud.import.cancel')), 1 /* TEXT */)
            ]),
            _: 1 /* STABLE */
          }),
          ($data.step > 0)
            ? (openBlock(), createBlock(_component_el_button, {
                key: 0,
                disabled: $options.busy,
                onClick: $options.previous
              }, {
                default: withCtx(() => [
                  createTextVNode(toDisplayString(_ctx.t('crud.import.previous')), 1 /* TEXT */)
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["disabled", "onClick"]))
            : createCommentVNode("v-if", true),
          ($data.step === 0)
            ? (openBlock(), createBlock(_component_el_button, {
                key: 1,
                type: "primary",
                disabled: !$data.sheet || $options.busy,
                onClick: _cache[3] || (_cache[3] = $event => ($data.step = 1))
              }, {
                default: withCtx(() => [
                  createTextVNode(toDisplayString(_ctx.t('crud.import.next')), 1 /* TEXT */)
                ]),
                _: 1 /* STABLE */
              }, 8 /* PROPS */, ["disabled"]))
            : ($data.step === 1)
              ? (openBlock(), createBlock(_component_el_button, {
                  key: 2,
                  type: "primary",
                  loading: $data.validating,
                  disabled: $options.busy || !$data.mapping.some(Boolean),
                  onClick: $options.validateRows
                }, {
                  default: withCtx(() => [
                    createTextVNode(toDisplayString(_ctx.t('crud.import.validate')), 1 /* TEXT */)
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["loading", "disabled", "onClick"]))
              : (openBlock(), createBlock(_component_el_button, {
                  key: 3,
                  type: "primary",
                  loading: $data.submitting,
                  disabled: !$options.canSubmit,
                  onClick: $options.submitImport
                }, {
                  default: withCtx(() => [
                    createTextVNode(toDisplayString(_ctx.t('crud.import.submit')), 1 /* TEXT */)
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["loading", "disabled", "onClick"]))
        ]),
        default: withCtx(() => [
          createElementVNode("div", _hoisted_1, [
            ($options.crud.isMobile)
              ? (openBlock(), createElementBlock("div", _hoisted_2, toDisplayString($data.step + 1) + "/3 · " + toDisplayString(_ctx.t(['crud.import.upload', 'crud.import.mapping', 'crud.import.preview'][$data.step])), 1 /* TEXT */))
              : (openBlock(), createBlock(_component_el_steps, {
                  key: 1,
                  active: $data.step,
                  simple: ""
                }, {
                  default: withCtx(() => [
                    createVNode(_component_el_step, {
                      title: _ctx.t('crud.import.upload')
                    }, null, 8 /* PROPS */, ["title"]),
                    createVNode(_component_el_step, {
                      title: _ctx.t('crud.import.mapping')
                    }, null, 8 /* PROPS */, ["title"]),
                    createVNode(_component_el_step, {
                      title: _ctx.t('crud.import.preview')
                    }, null, 8 /* PROPS */, ["title"])
                  ]),
                  _: 1 /* STABLE */
                }, 8 /* PROPS */, ["active"])),
            ($data.error)
              ? (openBlock(), createBlock(_component_el_alert, {
                  key: 2,
                  title: $data.error,
                  type: "error",
                  closable: false,
                  "show-icon": ""
                }, null, 8 /* PROPS */, ["title"]))
              : createCommentVNode("v-if", true),
            (!$data.columns.length)
              ? (openBlock(), createBlock(_component_el_alert, {
                  key: 3,
                  title: _ctx.t('crud.import.noColumns'),
                  type: "warning",
                  closable: false
                }, null, 8 /* PROPS */, ["title"]))
              : createCommentVNode("v-if", true),
            ($data.step === 0)
              ? (openBlock(), createElementBlock("div", _hoisted_3, [
                  createVNode(_component_el_upload, {
                    action: "#",
                    accept: ".xlsx,.xls,.csv",
                    "auto-upload": false,
                    "show-file-list": false,
                    "on-change": $options.handleFileChange,
                    disabled: !$data.columns.length || $data.submitting
                  }, {
                    tip: withCtx(() => [
                      createElementVNode("div", null, toDisplayString(_ctx.t('crud.import.fileHint')), 1 /* TEXT */)
                    ]),
                    default: withCtx(() => [
                      createVNode(_component_el_button, {
                        type: "primary",
                        loading: $data.parsing
                      }, {
                        default: withCtx(() => [
                          createTextVNode(toDisplayString(_ctx.t('crud.import.chooseFile')), 1 /* TEXT */)
                        ]),
                        _: 1 /* STABLE */
                      }, 8 /* PROPS */, ["loading"])
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["on-change", "disabled"]),
                  ($data.filename)
                    ? (openBlock(), createElementBlock("p", _hoisted_4, toDisplayString(_ctx.t('crud.import.filename')) + ": " + toDisplayString($data.filename), 1 /* TEXT */))
                    : createCommentVNode("v-if", true),
                  ($data.sheet)
                    ? (openBlock(), createElementBlock("p", _hoisted_5, toDisplayString(_ctx.t('crud.import.worksheet')) + ": " + toDisplayString($data.sheet.sheetName), 1 /* TEXT */))
                    : createCommentVNode("v-if", true)
                ]))
              : ($data.step === 1 && $data.sheet)
                ? (openBlock(), createBlock(_component_el_table, {
                    key: 5,
                    data: $options.mappingRows,
                    "row-key": "index",
                    "max-height": "420"
                  }, {
                    default: withCtx(() => [
                      createVNode(_component_el_table_column, {
                        prop: "source",
                        label: _ctx.t('crud.import.source'),
                        "min-width": "150"
                      }, null, 8 /* PROPS */, ["label"]),
                      createVNode(_component_el_table_column, {
                        label: _ctx.t('crud.import.sample'),
                        "min-width": "150"
                      }, {
                        default: withCtx((scope) => [
                          createTextVNode(toDisplayString($options.displayValue(scope.row.sample)), 1 /* TEXT */)
                        ]),
                        _: 1 /* STABLE */
                      }, 8 /* PROPS */, ["label"]),
                      createVNode(_component_el_table_column, {
                        label: _ctx.t('crud.import.target'),
                        "min-width": "220"
                      }, {
                        default: withCtx((scope) => [
                          createVNode(_component_el_select, {
                            modelValue: $data.mapping[scope.row.index],
                            "onUpdate:modelValue": $event => (($data.mapping[scope.row.index]) = $event),
                            clearable: "",
                            filterable: "",
                            placeholder: _ctx.t('crud.import.skip'),
                            disabled: $data.validating,
                            onChange: $options.clearPreview
                          }, {
                            default: withCtx(() => [
                              (openBlock(true), createElementBlock(Fragment, null, renderList($data.columns, (column) => {
                                return (openBlock(), createBlock(_component_el_option, {
                                  key: column.prop,
                                  label: column.label || column.prop,
                                  value: column.prop,
                                  disabled: $options.isMappedElsewhere(column.prop, scope.row.index)
                                }, null, 8 /* PROPS */, ["label", "value", "disabled"]))
                              }), 128 /* KEYED_FRAGMENT */))
                            ]),
                            _: 2 /* DYNAMIC */
                          }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["modelValue", "onUpdate:modelValue", "placeholder", "disabled", "onChange"])
                        ]),
                        _: 1 /* STABLE */
                      }, 8 /* PROPS */, ["label"])
                    ]),
                    _: 1 /* STABLE */
                  }, 8 /* PROPS */, ["data"]))
                : ($data.step === 2)
                  ? (openBlock(), createElementBlock("div", _hoisted_6, [
                      createVNode(_component_el_alert, {
                        title: $options.summary,
                        type: $options.invalidCount ? 'warning' : 'success',
                        closable: false
                      }, null, 8 /* PROPS */, ["title", "type"]),
                      ($options.invalidCount)
                        ? (openBlock(), createBlock(_component_el_checkbox, {
                            key: 0,
                            modelValue: $data.excludeInvalid,
                            "onUpdate:modelValue": _cache[0] || (_cache[0] = $event => (($data.excludeInvalid) = $event)),
                            disabled: $data.submitting
                          }, {
                            default: withCtx(() => [
                              createTextVNode(toDisplayString(_ctx.t('crud.import.excludeInvalid')), 1 /* TEXT */)
                            ]),
                            _: 1 /* STABLE */
                          }, 8 /* PROPS */, ["modelValue", "disabled"]))
                        : createCommentVNode("v-if", true),
                      createVNode(_component_el_table, {
                        data: $options.previewPage,
                        "row-key": "rowNumber",
                        "max-height": "420"
                      }, {
                        default: withCtx(() => [
                          createVNode(_component_el_table_column, {
                            prop: "rowNumber",
                            label: _ctx.t('crud.import.rowNumber'),
                            width: "110"
                          }, null, 8 /* PROPS */, ["label"]),
                          (openBlock(true), createElementBlock(Fragment, null, renderList($options.previewColumns, (column) => {
                            return (openBlock(), createBlock(_component_el_table_column, {
                              key: column.prop,
                              label: column.label || column.prop,
                              "min-width": "150"
                            }, {
                              default: withCtx((scope) => [
                                createTextVNode(toDisplayString($options.displayValue(scope.row.row[column.prop])), 1 /* TEXT */)
                              ]),
                              _: 2 /* DYNAMIC */
                            }, 1032 /* PROPS, DYNAMIC_SLOTS */, ["label"]))
                          }), 128 /* KEYED_FRAGMENT */)),
                          createVNode(_component_el_table_column, {
                            label: _ctx.t('crud.import.status'),
                            "min-width": "240"
                          }, {
                            default: withCtx((scope) => [
                              (!scope.row.errors.length)
                                ? (openBlock(), createBlock(_component_el_tag, {
                                    key: 0,
                                    type: "success"
                                  }, {
                                    default: withCtx(() => [
                                      createTextVNode(toDisplayString(_ctx.t('crud.import.valid')), 1 /* TEXT */)
                                    ]),
                                    _: 1 /* STABLE */
                                  }))
                                : createCommentVNode("v-if", true),
                              (openBlock(true), createElementBlock(Fragment, null, renderList(scope.row.errors, (issue, index) => {
                                return (openBlock(), createElementBlock("div", {
                                  key: `${issue.prop}:${index}`,
                                  class: "avue-crud-import__issue"
                                }, toDisplayString($options.issueText(issue)), 1 /* TEXT */))
                              }), 128 /* KEYED_FRAGMENT */))
                            ]),
                            _: 1 /* STABLE */
                          }, 8 /* PROPS */, ["label"])
                        ]),
                        _: 1 /* STABLE */
                      }, 8 /* PROPS */, ["data"]),
                      createVNode(_component_el_pagination, {
                        "current-page": $data.page,
                        "onUpdate:currentPage": _cache[1] || (_cache[1] = $event => (($data.page) = $event)),
                        "page-size": $data.pageSize,
                        total: $data.preview.length,
                        layout: "prev, pager, next, total"
                      }, null, 8 /* PROPS */, ["current-page", "page-size", "total"])
                    ]))
                  : createCommentVNode("v-if", true)
          ])
        ]),
        _: 1 /* STABLE */
      }, 8 /* PROPS */, ["modelValue", "title", "width", "append-to-body", "before-close"]))
    : createCommentVNode("v-if", true)
}

export { render };
