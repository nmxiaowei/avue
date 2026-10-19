# CRUD 数据导入、命名视图与批量编辑

批量编辑和命名视图默认在右侧工具栏显示图标入口，由 `dataToolsBtn` 统一控制；文件导入通过独立的 `importBtn` 按需开启。完整的内存数据示例见 [联合示例](../examples/element-plus/crud/data-operations.html)。示例中的导入会新增记录，批量修改会更新成功记录，查询、排序和分页都会作用于显示结果。

## 开启功能

```vue
<avue-crud
  ref="crud"
  v-model="form"
  v-model:search="search"
  v-model:page="page"
  :option="option"
  :data="rows"
  @search-change="searchChange"
  @import-success="importSuccess"
  @batch-success="batchSuccess"
/>
```

```ts
const option = {
  importBtn: true,
  dataToolsBtn: true,
  selection: true,
  rowKey: 'id',
  // 业务表、租户、用户分别隔离，不要在多用户应用中共用固定值。
  queryViewKey: `customers:${tenantId}:${userId}`,
  column: [
    { label: '编号', prop: 'id', readonly: true, import: false, batchEdit: false },
    { label: '姓名', prop: 'name', search: true, rules: [{ required: true, message: '请输入姓名' }] },
    { label: '城市', prop: 'city', bind: 'profile.city' },
  ],
};
```

| 选项 | 默认值 | 用途 |
| --- | --- | --- |
| `importBtn` | `false` | 显示文件导入向导 |
| `dataToolsBtn` | `true` | 统一控制右侧“批量编辑”和“查询视图”图标及对应功能 |
| `queryViewBtn` | `true` | 总开关开启时，显示“查询视图”图标；点击后在浮层中管理视图 |
| `batchEditBtn` | `true` | 总开关开启时，显示“批量编辑”图标；需配置 `selection: true` 并选中记录后使用 |
| 列 `import` | 未禁用 | 设置 `false` 后，该列不能成为导入目标 |
| 列 `batchEdit` | 未禁用 | 设置 `false` 后，该列不能参与批量编辑 |

设置 `dataToolsBtn: false` 会同时隐藏两个图标，停止查询视图功能并关闭批量编辑弹窗；不会影响独立的导入开关。总开关开启时，仍可通过 `queryViewBtn: false` 或 `batchEditBtn: false` 单独关闭其中一项。单项设为 `true` 不会覆盖关闭的总开关。

启用相应功能后，也可通过 CRUD 实例的 `rowImport()`、`rowBatchEdit()` 打开对应弹窗。

## Excel 导入向导

向导按“选择文件 → 映射字段 → 预览与校验”进行。支持 `.xlsx`、`.xls` 和 `.csv`，复用 `$Export.xlsx` 读取文件。组件本身不上传文件到固定服务地址。

表头先按 `prop` 自动匹配，再按 `label` 匹配；重复或有歧义的映射需要人工选择。未映射的列被忽略，同一目标路径不能重复映射。空白数据行跳过，默认最多 **1000 条有效数据行**。文件读取前还会检查体积，默认上限 **10 MiB（10 × 1024 × 1024 字节）**；`maxFileSize` 按字节配置，超过上限时不读取或解析文件。

```ts
option.importOptions = {
  maxRows: 1000,
  maxFileSize: 10 * 1024 * 1024, // 字节；默认 10 MiB
  headerRow: 0,       // 从 0 开始：0 表示第一行是表头
  sheetIndex: 0,      // 默认第一个工作表
  // sheetName: '客户', // 指定时优先于 sheetIndex
  async transform(row, context) {
    row.name = String(row.name || '').trim();
    // 可以修改当前副本并不返回，也可以返回一个新的完整对象。
    return row;
  },
  async validate(row, context) {
    // 可做业务校验；不要在预览阶段写入业务数据。
    if (row.amount > row.limit) return [{ prop: 'amount', message: '金额超出额度' }];
  },
};
```

处理顺序是字段转换、`transform`、列 `rules`/`required` 校验、`validate`。两种 hook 都支持异步 Promise；`transform` 返回 `undefined` 表示保留已修改的副本。`validate` 返回 `false`、错误字符串或 `{ prop, message }[]` 表示失败，返回 `true`/`undefined` 表示通过。抛错或 Promise 拒绝会显示为该行校验错误。

数值列会校验数字合法性；日期列识别 Excel 日期序号及受支持的日期文本，并按 `valueFormat` 输出。字典字段支持匹配已加载字典的值和唯一显示标签，`0`/`false` 不会当成空值。多选支持 JSON 数组或逗号分隔文本；JSON 字段需要合法 JSON。远程字典应先完成加载，再进行导入校验。

`bind: 'profile.city'` 会同时产生 `row.city` 和 `row.profile.city`。转换 hook 调整绑定字段时，建议更新其嵌套目标；校验前会依据嵌套目标同步别名。

有错误时会展示原始工作表行号和逐行原因。默认阻止提交；用户明确勾选“排除无效行”后，只提交校验通过的行。

### 导入提交方式

优先配置返回 Promise 的方法：

```ts
option.importMethod = async (rows, context) => {
  const result = await customerService.import(rows, context);
  await reloadRows();
  return result;
};
```

或者省略 `importMethod`，监听回调事件：

```vue
<avue-crud @import-submit="submitImport" />
```

```ts
function submitImport(rows, done, fail, context) {
  customerService.import(rows, context)
    .then(async result => { await reloadRows(); done(result); })
    .catch(fail);
}
```

两种方式不要同时承担提交逻辑：有 `importMethod` 时优先调用它。事件监听器的返回值不会自动完成提交，必须调用一次 `done(result)` 或 `fail(error)`。没有任何提交处理器时会立即给出错误提示，不会一直加载。

成功触发 `import-success(rows, result, context)`。组件不自动追加或修改父级 `data`，主键分配和业务数据刷新由调用方负责。提交失败保留预览，可重试本次有效行；**导入没有逐行服务端失败重试协议**，请在业务服务中明确全批次成功/失败或自行处理幂等。

`context` 包含：

| 字段 | 含义 |
| --- | --- |
| `filename` | 选择的文件名 |
| `sheetName` | 实际读取的工作表名称 |
| `mapping` | `{ source, target }[]`，原始表头与目标 `prop` |
| `rowNumber` | 仅转换和校验 hook 提供，原始工作表中的 1 起始行号 |

## 批量编辑

配置 `selection: true` 并勾选待处理记录后，点击右侧工具栏的“批量编辑”图标打开弹窗。没有选中记录时，该图标不可用。

批量编辑只处理打开弹窗时 `tableSelect` 中的选中记录，并保留独立原始快照。用户先选择要修改的字段：预览中未选择的字段保持快照原值，选中字段的显式空值用于清空；补丁编辑器会保留空值，不受全局 Form `filterNull` 配置影响。

`rowKey` 对应的字段必须存在且唯一，不允许批量修改。支持字符串、有限数字和布尔值，`0`、`false` 是有效标识；`1` 与 `'1'` 严格区分。缺失、空字符串或重复标识会阻止本批次操作。

预览会将 patch 合入每条原始记录，并针对**全部可写批量字段**执行列 `rules`/`required` 校验。因此，规则可通过 async-validator 的 `source` 参数读取当前行未修改的字段，未选中的必填字段缺失也会阻止提交。补丁编辑器自身不执行整行校验。

逐行校验默认最多同时处理 **4 行**，可以通过 `batchEditOptions.validationConcurrency` 调整。正数向下取整且至少为 1；非正数、非数字和非有限值使用默认值。这个限制按行计算，每行内部仍遵循 async-validator 的字段校验行为。

```ts
option.batchEditOptions = { validationConcurrency: 4 };
```

关闭、重新打开弹窗、组件卸载或校验配置失效后，旧队列停止启动后续行校验，并忽略旧结果；已经启动的业务 `asyncValidator` Promise 不会被强制中断。

批量补丁编辑器不执行列 `control` 或跨字段 `cascader` 联动，也不会逐条记录请求不同的联动字典。它使用当前已经加载的字典快照，让同一个修改值应用于选中记录。各行依赖条件不同的场景，应通过完整行 `validator`/`asyncValidator` 和业务提交校验处理；需要逐行展示不同控件或联动选项时，应使用单条编辑流程。

`bind` 写入嵌套目标并保留其兄弟字段。例如修改 `profile.city` 不会移除 `profile.note`；数组和 Date 值保留类型。传给提交方的 `rows` 是以打开弹窗时的快照生成的完整合并结果，`patch` 仅包含选中字段的值，以及它们对应的嵌套绑定路径。期间刷新父级 `data` 不会自动替换本批次快照。

业务提交应按 `context.fields` 的列定义，将 `patch[prop]` 写入**当前记录**：有 `bind` 时仅写入绑定路径，否则写入 `prop`。不要用完整快照替换后来更新的记录，也不要浅合并嵌套 patch，否则可能覆盖未选字段或嵌套兄弟字段。可使用 `context.originals` 中的版本号进行乐观锁校验，并在服务端原子地检查版本、更新选中字段及递增版本；记录已删除或版本不同应按主键返回失败。

联合示例为初始和导入记录分配 `version: 1`，仅对成功项递增版本；显示数据从当前嵌套路径重新生成别名。演示中的临时保存失败可直接重试，版本冲突则应关闭弹窗、刷新数据并重新选择记录。示例的路径工具仅处理它实际使用的点分对象路径；业务存在数组或带引号的绑定路径时，应使用与列定义一致的路径解析工具。

### 批量提交方式与重试

```ts
option.batchEditMethod = async (rows, patch, context) => {
  const result = await customerService.batchUpdate(rows, patch, context);
  await reloadRows();
  // 无 failures 表示全成功；失败 key 必须保留原行主键类型。
  return { failures: result.failures }; // [{ key: 12, message: '记录已被他人修改' }]
};
```

或者省略方法，使用 `batch-submit(rows, patch, done, fail, context)`：

```ts
function submitBatch(rows, patch, done, fail, context) {
  customerService.batchUpdate(rows, patch, context)
    .then(async result => { await reloadRows(); done(result); })
    .catch(fail);
}
```

- `done()` 或 Promise 成功返回不含 `failures` 的结果：全部成功并关闭弹窗。
- `done({ failures: [{ key, message }] })`：仅保留失败记录，成功记录移出本批次。只要已有成功记录，就锁定修改内容；再次提交只重试失败记录。
- `fail(error)` 或 Promise 拒绝：保留本次待提交记录供重试。
- 失败列表含未知、重复或类型不符的 key：提示响应格式问题并保留全部待提交记录。应先核对服务端结果，避免重复执行已经成功的业务操作。

`batchEditMethod` 优先于事件监听；事件模式必须调用 `done`/`fail`，返回 Promise 本身不会替代回调。多次完成回调及过期回调会忽略。

| `context` 字段 | 含义 |
| --- | --- |
| `batchId` | 本次打开弹窗创建的批次标识，失败重试保持不变 |
| `rowKey` | 主键字段名 |
| `attempt` | 从 1 开始的提交次数 |
| `keys` | 本次实际提交的主键，重试仅含失败项 |
| `fields` | 本批次选中的字段 `prop` |
| `originals` | 本次实际提交记录对应的原始快照 |

当本次有成功记录时触发 `batch-success(result, context)`，事件的 context 另含 `successfulKeys`、`failedKeys`。全部失败不会触发成功事件。业务负责更新成功项或重新加载数据；组件始终不会直接修改父级 `data`。

弹窗打开期间，可写字段、规则、绑定路径、相关字典或字典属性变化会使旧预览失效，需要重新选择字段并预览。若本批次已经部分成功、正在提交或主键字段发生变化，则停止当前批次：核对业务保存结果后，关闭弹窗并重新选择待处理记录。不会把已成功记录放回当前待提交列表。

导入和批量编辑的提交载荷均与内部状态隔离。重复点击、关闭弹窗、重新打开和卸载后，旧异步结果不会继续更新当前界面。关闭弹窗不等同于取消业务已发出的服务端请求，服务端仍应保证操作的幂等性。

## 可写字段范围

两种数据操作会从原始列树递归读取分组中的叶子列，并排除 `readonly: true`、`disabled: true`、`detail: true` 等不可写配置。导入额外尊重 `addReadonly`、`addDisabled`、`addDetail`；批量编辑尊重对应 `edit*` 配置。组级只读、禁用、模式开关 `import: false` / `batchEdit: false` 等限制也作用于全部子列，不能通过展平后的叶子列绕过。

显隐与 Form 一致：`display` 非空时优先使用它；仅当其为 `undefined`、`null` 或空字符串时，才使用导入的 `addDisplay` 或批量编辑的 `editDisplay`。最终显示值为 `false` 时排除该列及其子列。例如 `display: true, editDisplay: false` 仍可参与批量编辑，单独设置 `editDisplay: false` 则不可参与。

当前不支持导入/批量编辑上传、动态子表、树、级联选择、表格选择、地图、图片及自定义 `component`/`render`/`renderForm` 等复杂控件，自定义表单不会自动退化成普通文本框。批量编辑还排除主键字段。普通输入、数字、日期和已加载字典的选择类控件适用；需要特殊转换的导入字段可使用 `transform`，但它不会让被排除的控件自动获得完整交互支持。

## 命名视图

命名视图的入口是右侧工具栏中的单个“查询视图”图标按钮，与“批量编辑”使用统一的工具栏风格。点击图标打开浮层，在其中选择已有视图、输入名称、新建或覆盖保存、重命名、删除和恢复默认设置；这些操作控件不占用外部工具栏。

视图保存搜索模型、排序、列筛选、列显隐/顺序/宽度和每页条数，不保存业务数据。切换视图将页码恢复为 1，清理上一视图多余的查询字段，并触发一次正常的 `search-change`。

列布局支持多级表头中有 `prop` 的组和叶子列，恢复显隐、固定位置、宽度及同级顺序，同时保留当前配置的树形结构；新列使用当前默认值，已删除列忽略。旧视图不会覆盖当前列的排序能力或筛选选项定义。当前列显式设置 `sortable: false` 时清除它保存的排序；`filters: false` 时清除筛选；明确配置筛选数组时仅恢复其中仍有效的选中值，合法的 `0`/`false` 也会保留。未明确限定筛选项的列保留原有兼容行为。

初始化只加载视图列表，**不会自动应用上次选中的视图**。需要主动恢复时，在业务确定用户、租户和数据权限后调用 `applyQueryView(id)`。配置发生变化时，已经移除的列字段和对应布局会被忽略。

```ts
function searchChange(params, done) {
  const instance = crud.value;
  queryCustomers({
    search: params,
    sort: instance.queryViewSort,
    filters: instance.queryViewFilters,
    pageSize: page.value.pageSize,
    currentPage: 1,
  }).then(result => {
    rows.value = result.rows;
    page.value.total = result.total;
  }).finally(done);
}
```

应用视图时，内部恢复表格排序/筛选不会重复发出普通 `sort-change`、`filter-change` 请求；在 `search-change` 中一并读取恢复后的 `queryViewSort` 和 `queryViewFilters`。`query-view-change(view)` 仅用作应用完成通知，恢复默认时参数为 `null`，不要再在该事件里重复查询。平常用户直接排序、筛选和翻页时，继续在对应 CRUD 事件中刷新业务数据。

### 存储与异步适配器

默认使用 `localStorage`，可设置 `queryViewStorage: 'sessionStorage'`。兼容别名 `local`/`session` 与对应完整名称使用相同存储命名空间。键名为 `AVUE_QUERY_VIEWS:<queryViewKey>`；没有 `queryViewKey` 时依次尝试 `tableId`、`columnStateKey`，都没有则仅在当前组件实例的内存中保存。

生产系统应明确配置包含表标识、用户和租户的 key，用户切换时同步切换 key。浏览器存储不是权限隔离措施，服务端适配器也必须验证当前身份，不能只信任客户端提供的 key。

“恢复默认”的快照也按存储类型和实际 key 隔离：首次进入该 key、搜索默认值稳定后记录当时的搜索、排序、筛选、列布局和每页条数；再次进入同一 key 复用它首次记录的默认快照。切换业务上下文时，应同步准备该上下文的搜索默认值和列配置；普通的同 key 配置更新不会把用户当前编辑重新记为默认。

浏览器存储不可用或达到配额时，界面显示提示并降级为当前组件的内存状态；刷新后不能保证恢复。损坏缓存会显示可重试的错误，不会直接应用其内容。

```ts
option.queryViewLoad = async key => {
  // 返回视图数组、{ version: 1, views: [...] } 或表示暂无视图的 null。
  return viewService.load(key);
};
option.queryViewSave = async (views, key) => {
  await viewService.save(key, views);
};
```

适配器可同步返回也可返回 Promise，建议成对配置。加载/保存失败会显示错误且保留已确认状态；同 key 的异步写入按序执行，不同 key 的加载/保存互不等待，旧 key 的挂起请求不会阻塞新上下文。过期 key、较旧请求或卸载后的结果不会覆盖当前列表。同 key 的并发公开保存调用仍按较新调用优先处理；需要保留每次新增结果时，应等待前一次保存完成再发起下一次。

| 实例方法 | 行为与返回值 |
| --- | --- |
| `saveQueryView(name, id?)` | 新建或覆盖快照；返回 `Promise<view \| null>` |
| `applyQueryView(id)` | 应用视图并触发一次查询；返回 `Promise<boolean>` |
| `renameQueryView(id, name)` | 重命名；返回 `Promise<view \| null>` |
| `removeQueryView(id)` | 删除；返回 `Promise<boolean>` |
| `resetQueryView()` | 恢复当前存储类型和 key 首次捕获的默认视图，不删除保存列表；返回 `Promise<boolean>` |
| `reloadQueryViews()` | 重新加载列表；返回 `Promise<view[] \| null>` |

名称会去除首尾空白，空名和不区分大小写的重名会被拒绝。保存后的视图结构使用 `version: 1`。

视图可包含以下类型元数据。自定义存储适配器应完整保存、返回这些字段及其他视图元数据，不要仅存储 `search`：

- `emptySearchFields?: string[]`：保留显式清空为 `undefined` 的查询字段，避免 JSON 存储省略该值后，重新加载时恢复成配置默认值。
- `searchDatePaths?: string[][]`：记录搜索模型中真实 `Date` 值的路径片段，例如 `[['joinedAt'], ['dateRange', '0']]`。JSON 中的日期文本加载后仅按这些记录恢复成 `Date`，支持嵌套对象和日期数组；原本就是 ISO 字符串的业务字段不会被自动转换。

## TypeScript 与 ESM

类型从包入口导出，使用 `import type` 不会增加运行时依赖：

```ts
import type {
  AvueCrudDataColumn, AvueCrudFeatureOptions, AvueCrudFeatureInstance,
  AvueCrudImportOptions, AvueCrudImportContext, AvueCrudFieldIssue,
  AvueCrudBatchEditOptions, AvueCrudBatchContext, AvueCrudBatchSuccessContext, AvueCrudBatchResult, AvueCrudRowKey,
  AvueCrudQueryView,
} from '@smallwei/avue';
```

`AvueCrudFeatureOptions<Row>` 描述三组新增 option；`AvueCrudDataColumn<Row>` 包含列开关；`AvueCrudImportOptions<Row>` 和批量 context 可绑定业务行类型。`AvueCrudBatchEditOptions` 声明逐行校验并发配置，`AvueCrudBatchSuccessContext<Row>` 额外声明成功和失败主键。`AvueCrudFeatureInstance` 包含公开的方法、视图列表、`queryViewLoading`/`queryViewApplying` 和 `queryViewSort`/`queryViewFilters` 状态。

ESM 应用沿用现有 Avue、Vue 和 Element Plus 安装方式。Excel 解析/导出仍需要项目已有的 XLSX 支持（浏览器环境下提供 `window.XLSX`），`$Export.excel` 通过浏览器下载生成的文件。联合示例沿用已有 Excel 页的资源配置，加载 `examples/cdn/xlsx/xlsx.full.min.js` 和 `examples/cdn/filesaver/FileSaver.min.js`，没有新增外部 CDN 或业务服务地址。

## 运行示例与验证范围

运行 `pnpm examples:dev` 后访问 `/examples/element-plus/crud/data-operations.html`。该静态页与其他示例一致，引用本地 `dist/avue.js`；浏览器包需要包含本次功能才能展示新增入口。

`tests/crud-demo.test.cjs` 直接提取并执行联合示例的真实内联脚本，检查本地资源路径，并验证版本分配、选中路径更新、未选字段保留、删除/版本冲突和部分失败重试。它不加载浏览器控件；真实文件选择、下载、控件交互和服务端接口联调仍需在对应环境验收。
