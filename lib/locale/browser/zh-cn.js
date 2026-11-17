(function (global) {
var locale = (function () {
  'use strict';

  const zhCN = {
      title: 'Excel 导入', upload: '选择文件', mapping: '字段映射', preview: '预览与校验',
      chooseFile: '选择 Excel 文件', fileHint: '支持 .xlsx、.xls、.csv；请为每一列填写唯一表头。',
      source: '文件列', sample: '示例值', target: '目标字段', skip: '忽略此列',
      previous: '上一步', next: '下一步', validate: '校验并预览', cancel: '取消', submit: '确认导入',
      filename: '文件', worksheet: '工作表', rowNumber: '原始行号', status: '校验结果', valid: '通过',
      summary: '共 {total} 行，通过 {valid} 行，错误 {invalid} 行。', excludeInvalid: '明确排除错误行，仅导入通过的记录',
      noColumns: '当前没有允许导入的字段。',
      readerUnavailable: '文件读取组件暂不可用，请联系管理员。', parseFailed: '文件解析失败，请检查文件与工作表。',
      noData: '文件中没有可导入的数据行。', emptyHeader: '文件存在空表头，请补全后重新选择文件。',
      duplicateHeader: '表头“{header}”重复，请改为唯一名称后重新导入。', tooManyRows: '单次最多导入 {max} 行。',
      fileTooLarge: '文件过大，最多允许 {max}，请选择更小的文件。',
      invalidMapping: '字段映射已失效，请重新选择目标字段。', duplicateMapping: '同一目标字段不能被重复映射。',
      mappingRequired: '请至少映射一个字段。', required: '请填写{field}。', invalidNumber: '请输入有效数字。', invalidBoolean: '请输入 true/false、1/0 或是/否。',
      invalidDate: '日期格式无效。', invalidJson: 'JSON 格式无效。', invalidDictionary: '未找到对应的字典值或名称。',
      ambiguousDictionary: '字典值或名称存在歧义，请使用明确的字典值。', invalidValue: '字段值无法转换。',
      dictionaryUnavailable: '字段选项尚未加载或为空，请稍后重新校验。',
      contextChanged: '字段或选项已变更，请重新校验后再导入。',
      fileOptionsChanged: '文件读取设置已变更，请重新选择文件。',
      invalidTransform: '转换函数必须返回一条有效记录。', invalidRow: '记录未通过自定义校验。',
      validationFailed: '记录校验失败。', noHandler: '导入服务尚未配置，请联系管理员。',
      submitFailed: '导入失败，请检查错误后重试。',
  };
  var crudImport = {
      'zh-cn': zhCN};

  var queryView = {
      'zh-cn': {
          title: '查询视图',
          select: '选择查询视图', name: '视图名称', save: '保存视图', saveNew: '保存为新视图',
          update: '更新当前', rename: '重命名', remove: '删除视图', reset: '恢复默认',
          invalidName: '请输入视图名称', duplicateName: '已存在同名视图，请使用其他名称',
          notFound: '该视图已不存在，请重新选择', invalidCache: '视图缓存已损坏，可重新保存',
          memoryOnly: '当前查询视图仅保存在本次会话', retry: '重试',
          storageUnavailable: '当前查询视图仅保存在本次会话',
          loadFailed: '加载视图失败，请重试', saveFailed: '保存视图失败，请重试',
          applyFailed: '应用视图失败，请重试',
      }};

  var printPreview = {
      'zh-cn': {
          title: '打印预览',
          paper: '纸张',
          orientation: '纸张方向',
          portrait: '纵向',
          landscape: '横向',
          margin: '页边距（mm）',
          fontSize: '字号（px）',
          documentTitle: '打印标题',
          showTitle: '显示标题',
          columns: '打印列',
          hint: '打印机、份数与最终分页可在系统打印窗口确认。',
          zoom: '预览缩放',
          fit: '适应宽度',
          retry: '重新加载',
          loading: '正在准备打印内容…',
          confirm: '调整完成后点击打印',
          close: '关闭',
          print: '打印',
      }};

  var zhCn = {
      printPreview: printPreview['zh-cn'],
      common: {
          submitBtn: '确定',
          cancelBtn: '取消',
          closeBtn: '关闭',
          condition: '条件',
          display: '显示',
          hide: '隐藏',
          view: '查看',
          select: '选择',
          more: '更多',
          tip: '提示'
      },
      tip: {
          select: '请选择',
          input: '请输入'
      },
      check: {
          checkAll: '全选'
      },
      upload: {
          upload: '点击上传',
          tip: '将文件拖到此处，或点击上传'
      },
      time: {
          start: '开始时间',
          end: '结束时间'
      },
      date: {
          start: '开始日期',
          end: '结束日期',
          t: '今天',
          y: '昨天',
          n: '最近 7 天',
          a: '全部'
      },
      form: {
          printBtn: '打印',
          mockBtn: '模拟',
          submitBtn: '提交',
          emptyBtn: '清空'
      },
      countdown: {
          day: '天',
          hour: '时',
          minute: '分',
          second: '秒'
      },
      product: {
          sold: '已售 {value}',
          stock: '库存 {value}',
          buyNow: '立即购买',
          addToCart: '加入购物车'
      },
      chat: {
          sendBtn: '发送',
          quickReplyPlaceholder: '请输入快捷回复语',
          addressRequired: '地址不能为空',
          addressPlaceholder: '请输入地址',
          inputPlaceholder: '请输入...',
          uploadImageTitle: '图片上传',
          uploadVideoTitle: '视频上传',
          uploadFileTitle: '文件上传',
          notificationDenied: '用户拒绝了通知权限。',
          notificationRejected: '用户拒绝了通知权限申请。',
          fileLabel: '文件',
          mapLabel: '地图'
      },
      flow: {
          deleteNodeConfirm: '确定要删除节点 {nodeId} 吗？',
          deleteLineConfirm: '确定删除所点击的线吗？',
          noSelfConnect: '不能连接自己',
          noDuplicateConnect: '不能重复连线',
          noLoopConnect: '不能回环哦'
      },
      login: {
          usernameLabel: '用户名',
          usernamePlaceholder: '请输入用户名',
          passwordLabel: '密码',
          passwordPlaceholder: '请输入密码',
          codeLabel: '验证码',
          codePlaceholder: '请输入验证码',
          submitBtn: '登录',
          sendCode: '发送验证码',
          resendCode: '{time}s后重获取'
      },
      tree: {
          filterPlaceholder: '输入关键字进行过滤'
      },
      map: {
          searchPlaceholder: '输入关键字选取地点'
      },
      cron: {
          placeholder: '点击配置Cron表达式',
          title: 'Cron表达式配置',
          expression: 'Cron表达式：',
          nextTimes: '最近执行时间：',
          units: {
              second: '秒',
              minute: '分',
              hour: '时',
              day: '日',
              month: '月',
              week: '周'
          },
          weekLabels: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
          every: '每{label}执行',
          notSpecify: '不指定',
          range: '周期',
          from: '从',
          to: '到',
          step: '步长',
          startingFrom: '从',
          everyInterval: '开始，每',
          specify: '指定',
          invalidFormat: '表达式格式错误',
          noNextTimes: '无法计算执行时间',
          parseError: '表达式解析错误'
      },
      input: {
          phoneCodePlaceholder: '区号',
          phonePlaceholder: '请输入手机号',
          currencyPlaceholder: '请输入金额',
          bankCardPlaceholder: '请输入银行卡号',
          idCardPlaceholder: '请输入身份证号',
          emailPlaceholder: '请输入邮箱',
          platePlaceholder: '请输入车牌号',
          ipPlaceholder: '请输入IP地址',
          macPlaceholder: '请输入MAC地址',
          usccPlaceholder: '请输入统一社会信用代码',
          countries: {
              cn: '中国',
              hk: '香港',
              mo: '澳门',
              tw: '台湾',
              usca: '美国/加拿大',
              uk: '英国',
              jp: '日本',
              kr: '韩国',
              sg: '新加坡',
              au: '澳大利亚',
              de: '德国',
              fr: '法国',
              it: '意大利',
              ru: '俄罗斯',
              in: '印度',
              br: '巴西',
              es: '西班牙',
              nl: '荷兰',
              ch: '瑞士',
              se: '瑞典',
              my: '马来西亚',
              th: '泰国',
              vn: '越南',
              id: '印尼',
              ph: '菲律宾'
          },
          plateProvinces: ['京', '津', '沪', '渝', '冀', '豫', '云', '辽', '黑', '湘', '皖', '鲁', '新', '苏', '浙', '赣', '鄂', '桂', '甘', '晋', '蒙', '陕', '吉', '闽', '贵', '粤', '川', '青', '藏', '琼', '宁', '港', '澳', '台'],
          bankCardTypes: {
              unionpay: '银联卡'
          },
          genders: {
              female: '女',
              male: '男'
          },
          regions: {
              '11': '北京',
              '12': '天津',
              '13': '河北',
              '14': '山西',
              '15': '内蒙古',
              '21': '辽宁',
              '22': '吉林',
              '23': '黑龙江',
              '31': '上海',
              '32': '江苏',
              '33': '浙江',
              '34': '安徽',
              '35': '福建',
              '36': '江西',
              '37': '山东',
              '41': '河南',
              '42': '湖北',
              '43': '湖南',
              '44': '广东',
              '45': '广西',
              '46': '海南',
              '50': '重庆',
              '51': '四川',
              '52': '贵州',
              '53': '云南',
              '54': '西藏',
              '61': '陕西',
              '62': '甘肃',
              '63': '青海',
              '64': '宁夏',
              '65': '新疆',
              '71': '台湾',
              '81': '香港',
              '82': '澳门'
          },
          unknownRegion: '未知地区'
      },
      task: {
          priorityAliases: {
              high: ['high', '高'],
              medium: ['medium', '中'],
              low: ['low', '低']
          }
      },
      weather: {
          aliases: {
              sunny: ['sunny', 'clear', '晴'],
              cloudy: ['cloudy', 'partly cloudy', '多云'],
              overcast: ['overcast', '阴'],
              rain: ['rain', 'rainy', '雨'],
              snow: ['snow', 'snowy', '雪']
          }
      },
      crud: {
          import: crudImport['zh-cn'],
          queryView: queryView['zh-cn'],
          excel: {
              name: '文件名',
              type: '数据范围',
              typeDic: {
                  true: '当前页数据',
                  false: '勾选数据'
              },
              prop: '字段',
              params: '导出项',
              paramsDic: {
                  header: '表头',
                  data: '数据源',
                  headers: '复杂表头',
                  sum: '合计'
              }
          },
          filter: {
              addBtn: '新增条件',
              clearBtn: '清空',
              resetBtn: '重置',
              cancelBtn: '取消',
              submitBtn: '确定'
          },
          column: {
              name: '列名',
              hide: '隐藏',
              fixed: '冻结',
              filters: '筛选',
              sortable: '排序',
              index: '序号',
              width: '宽度',
              reset: '重置列设置',
              all: '全部',
              restore: '恢复默认',
              cancel: '取消',
              confirm: '确认',
              fixedLeft: '固定到左侧',
              fixedRight: '固定到右侧'
          },
          emptyText: '暂无数据',
          tipStartTitle: '已选择',
          tipEndTitle: '项',
          editTitle: '编辑',
          copyTitle: '复制',
          addTitle: '新增',
          viewTitle: '查看',
          filterTitle: '筛选条件',
          showTitle: '列设置',
          menu: '操作',
          addBtn: '新增',
          show: '显示',
          hide: '隐藏',
          open: '展开',
          shrink: '收起',
          printBtn: '打印',
          refreshBtn: '刷新',
          columnBtn: '列设置',
          filterBtn: '筛选',
          gridBtn: '卡片视图',
          mockBtn: '模拟',
          excelBtn: '导出',
          updateBtn: '更新',
          cancelBtn: '取消',
          searchBtn: '搜索',
          emptyBtn: '清空',
          menuBtn: '菜单',
          saveBtn: '保存',
          viewBtn: '查看',
          editBtn: '编辑',
          copyBtn: '复制',
          delBtn: '删除'
      }
  };

  return zhCn;

})();
  global.AVUE_LANG = global.AVUE_LANG || {};
  global.AVUE_LANG["zh-cn"] = locale;
  global["avueLocaleZhCn"] = locale;
  global["zhCn"] = locale;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
