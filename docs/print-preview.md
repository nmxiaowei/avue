# 打印预览与调整

`$Print` 默认先打开打印预览。用户可以调整纸张、方向、统一页边距、字号、标题，以及表格需要打印的列，再点击“打印”进入浏览器打印窗口。

完整演示见 [打印组件示例](../examples/element-plus/print/index.html)。运行 `pnpm examples:dev` 后，打开 `http://127.0.0.1:5175/examples/element-plus/print/index.html`。

## 普通内容与表单

```ts
const preview = this.$Print('#voucher', {
  documentTitle: '授权确认单',
  title: '授权确认单',
  paperSize: 'A4',
  orientation: 'portrait',
  margin: 12,
  fontSize: 12,
  onError: error => this.$message.error(error.message),
});

// 内容准备好后，也可以通过实例触发打印。
// preview.print();
// 页面卸载或业务流程结束时关闭预览。
// preview.close();
```

目标可以是 CSS 选择器、`HTMLElement`，或带有 `$el` 的 Vue 组件实例。打印使用目标内容的副本，保留打开预览时输入框、文本框及选择框的当前值；预览里的设置不会改写原页面。标记 `.no-print` 或 `data-print-ignore="true"` 的内容会被移除。

原有 `new $Print(target, options)` 调用方式继续可用。需要直接进入浏览器打印窗口时，设置 `preview: false`。

## CRUD 内置打印按钮

```ts
const option = {
  title: '费用报销明细',
  printBtn: true,
  printOptions: {
    paperSize: 'A4',
    orientation: 'landscape',
    margin: 12,
    fontSize: 12,
  },
  column: [
    { label: '申请人', prop: 'name' },
    { label: '金额', prop: 'amount' },
    { label: '备注', prop: 'remark' },
  ],
};
```

内置打印按钮复用 `$Print`，默认使用 CRUD 标题，过滤选择列和操作列，并打印当前表格已渲染的记录。分页或远程加载的表格不会自动查询其他页面；需要打印更多记录时，应先由业务页面准备对应数据。

预览会提供可打印列的勾选项。`columnIndexes` 可设置最初选中的列，索引从 `0` 开始，使用原始表头的叶子列位置；隐藏的选择列、操作列也可能占据原始索引，因此它与 `option.column` 的数组下标不一定相同。未提供时默认包含所有可打印列。

## 配置

| 配置 | 默认值 | 说明 |
| --- | --- | --- |
| `preview` | `true` | 先打开可调整的预览；`false` 直接打印 |
| `paperSize` | `'A4'` | `'A4'`、`'A3'`、`'Letter'` |
| `orientation` | `'portrait'` | `'portrait'` 纵向、`'landscape'` 横向 |
| `margin` | `12` | 四边统一页边距，单位 mm，范围 0～40 |
| `fontSize` | `12` | 内容字号，单位 px，范围 8～24 |
| `title` | 自动读取 | 打印内容标题；传空字符串可清空，CRUD 默认读取 `option.title` |
| `showTitle` | `true` | 是否显示打印标题 |
| `documentTitle` | 打印标题或页面标题 | 浏览器打印任务标题 |
| `columnIndexes` | 所有可打印列 | 表格原始叶子列索引数组，仅影响打印内容 |
| `hiddenColumnLabels` | 无 | 根据表头文字排除列；CRUD 默认排除操作列 |
| `emptyText` | `'暂无数据'` | 表格无记录时的文案 |
| `noPrint` | `'.no-print'` | 从打印副本中移除内容的 CSS 选择器 |
| `timeout` | `15000` | 打印资源加载超时，单位 ms |

## 实例与回调

`$Print` 返回实例，提供 `print(): boolean` 和 `close(): void`。`print()` 在内容未就绪、正在打印或实例已关闭时返回 `false`；`close()` 关闭预览并释放打印资源。

| 回调 | 触发时机 |
| --- | --- |
| `onReady` | 初次打印内容及资源准备好 |
| `onBeforePrint` | 即将调用浏览器打印窗口 |
| `onAfterPrint` | 浏览器打印窗口结束，包括取消打印 |
| `onClose` | 预览关闭、实例资源释放 |
| `onError(error)` | 打印内容或资源准备失败 |

预览中的纸张和布局用于提前调整内容；打印机、份数及最终分页在浏览器打印窗口中确认。`onAfterPrint` 不能作为实际出纸成功的依据。
