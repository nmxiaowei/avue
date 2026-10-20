(function (global) {
var locale = (function () {
  'use strict';

  var crudImport = {
      en: {
          title: 'Import Excel', upload: 'Select file', mapping: 'Map fields', preview: 'Preview and validate',
          chooseFile: 'Choose Excel file', fileHint: 'Supports .xlsx, .xls and .csv. Every column needs a unique header.',
          source: 'Source column', sample: 'Sample', target: 'Target field', skip: 'Ignore column',
          previous: 'Previous', next: 'Next', validate: 'Validate and preview', cancel: 'Cancel', submit: 'Import',
          filename: 'File', worksheet: 'Worksheet', rowNumber: 'Source row', status: 'Validation', valid: 'Valid',
          summary: '{total} rows: {valid} valid, {invalid} invalid.', excludeInvalid: 'Explicitly exclude invalid rows and import valid records only',
          noColumns: 'No fields are currently available for import.',
          readerUnavailable: 'The file reader is unavailable. Contact your administrator.', parseFailed: 'Cannot parse this file. Check the file and worksheet.',
          noData: 'The file contains no data rows.', emptyHeader: 'An empty header was found. Fill it in and select the file again.',
          duplicateHeader: 'Duplicate header "{header}". Use unique headers.', tooManyRows: 'Import at most {max} rows at a time.',
          fileTooLarge: 'The file exceeds {max}. Choose a smaller file.',
          invalidMapping: 'A field mapping is no longer valid. Select the target again.', duplicateMapping: 'A target field cannot be mapped more than once.',
          mappingRequired: 'Map at least one field.', required: '{field} is required.', invalidNumber: 'Enter a valid number.', invalidBoolean: 'Enter true/false, 1/0 or yes/no.',
          invalidDate: 'Invalid date.', invalidJson: 'Invalid JSON.', invalidDictionary: 'No matching dictionary value or label.',
          ambiguousDictionary: 'This dictionary value or label is ambiguous. Use an explicit value.', invalidValue: 'Cannot convert the field value.',
          dictionaryUnavailable: 'Field options are empty or still loading. Validate again later.',
          contextChanged: 'Fields or options changed. Validate again before importing.',
          fileOptionsChanged: 'File reading settings changed. Select the file again.',
          invalidTransform: 'The transform must return a valid record.', invalidRow: 'Custom validation rejected this record.',
          validationFailed: 'Row validation failed.', noHandler: 'The import service is not configured. Contact your administrator.',
          submitFailed: 'Import failed. Review the error and retry.',
      },
  };

  var queryView = {
      en: {
          title: 'Query views',
          select: 'Select a query view', name: 'View name', save: 'Save view', saveNew: 'Save as new view',
          update: 'Update current', rename: 'Rename', remove: 'Delete view', reset: 'Restore defaults',
          invalidName: 'Enter a view name', duplicateName: 'A view with this name already exists',
          notFound: 'This view no longer exists. Select another view', invalidCache: 'The view cache is invalid. Save the view again',
          memoryOnly: 'Query views are kept in this session only', retry: 'Retry',
          storageUnavailable: 'Query views are kept in this session only',
          loadFailed: 'Could not load views. Try again', saveFailed: 'Could not save the view. Try again',
          applyFailed: 'Could not apply the view. Try again',
      },
  };

  var printPreview = {
      en: {
          title: 'Print preview',
          paper: 'Paper size',
          orientation: 'Orientation',
          portrait: 'Portrait',
          landscape: 'Landscape',
          margin: 'Margin (mm)',
          fontSize: 'Font size (px)',
          documentTitle: 'Print title',
          showTitle: 'Show title',
          columns: 'Columns to print',
          hint: 'Choose the printer, copies, and final pagination in the system print dialog.',
          zoom: 'Preview zoom',
          fit: 'Fit to width',
          retry: 'Reload',
          loading: 'Preparing print content…',
          confirm: 'Adjust the settings, then click Print',
          close: 'Close',
          print: 'Print',
      },
  };

  var en = {
      printPreview: printPreview.en,
      common: {
          submitBtn: 'Confirm',
          cancelBtn: 'Cancel',
          closeBtn: 'Close',
          condition: 'Condition',
          display: 'Display',
          hide: 'Hide',
          view: 'View',
          select: 'Select',
          more: 'More',
          tip: 'Tip'
      },
      tip: {
          select: 'Please select',
          input: 'Please enter'
      },
      check: {
          checkAll: 'Select all'
      },
      upload: {
          upload: 'Click to upload',
          tip: 'Drag files here, or click to upload'
      },
      time: {
          start: 'Start Time',
          end: 'End Time'
      },
      date: {
          start: 'Start Date',
          end: 'End Date',
          t: 'Today',
          y: 'Yesterday',
          n: 'Last 7 Days',
          a: 'All'
      },
      form: {
          printBtn: 'Print',
          mockBtn: 'Mock',
          submitBtn: 'Submit',
          emptyBtn: 'Reset'
      },
      countdown: {
          day: 'Days',
          hour: 'Hours',
          minute: 'Minutes',
          second: 'Seconds'
      },
      product: {
          sold: 'Sold {value}',
          stock: 'Stock {value}',
          buyNow: 'Buy Now',
          addToCart: 'Add to Cart'
      },
      chat: {
          sendBtn: 'Send',
          quickReplyPlaceholder: 'Enter a quick reply',
          addressRequired: 'Address is required',
          addressPlaceholder: 'Enter address',
          inputPlaceholder: 'Please enter...',
          uploadImageTitle: 'Upload Image',
          uploadVideoTitle: 'Upload Video',
          uploadFileTitle: 'Upload File',
          notificationDenied: 'Notification permission was denied.',
          notificationRejected: 'Notification request was rejected.',
          fileLabel: 'File',
          mapLabel: 'Map'
      },
      flow: {
          deleteNodeConfirm: 'Are you sure you want to delete node {nodeId}?',
          deleteLineConfirm: 'Delete the selected line?',
          noSelfConnect: 'Cannot connect to itself',
          noDuplicateConnect: 'Duplicate connections are not allowed',
          noLoopConnect: 'Loop connections are not allowed'
      },
      login: {
          usernameLabel: 'Username',
          usernamePlaceholder: 'Please enter username',
          passwordLabel: 'Password',
          passwordPlaceholder: 'Please enter password',
          codeLabel: 'Verification Code',
          codePlaceholder: 'Please enter verification code',
          submitBtn: 'Login',
          sendCode: 'Send Code',
          resendCode: 'Retry in {time}s'
      },
      tree: {
          filterPlaceholder: 'Enter keywords to filter'
      },
      map: {
          searchPlaceholder: 'Enter keywords to pick a location'
      },
      cron: {
          placeholder: 'Click to configure Cron expression',
          title: 'Cron Expression',
          expression: 'Cron Expression:',
          nextTimes: 'Next execution times:',
          units: {
              second: 'Second',
              minute: 'Minute',
              hour: 'Hour',
              day: 'Day',
              month: 'Month',
              week: 'Week'
          },
          weekLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
          every: 'Every {label}',
          notSpecify: 'Not specified',
          range: 'Range',
          from: 'From',
          to: 'To',
          step: 'Step',
          startingFrom: 'Starting from',
          everyInterval: 'every',
          specify: 'Specific',
          invalidFormat: 'Invalid expression format',
          noNextTimes: 'Unable to calculate execution times',
          parseError: 'Expression parse error'
      },
      input: {
          phoneCodePlaceholder: 'Code',
          phonePlaceholder: 'Please enter phone number',
          currencyPlaceholder: 'Please enter amount',
          bankCardPlaceholder: 'Please enter bank card number',
          idCardPlaceholder: 'Please enter ID number',
          emailPlaceholder: 'Please enter email',
          platePlaceholder: 'Please enter license plate',
          ipPlaceholder: 'Please enter IP address',
          macPlaceholder: 'Please enter MAC address',
          usccPlaceholder: 'Please enter unified social credit code',
          countries: {
              cn: 'China',
              hk: 'Hong Kong',
              mo: 'Macao',
              tw: 'Taiwan',
              usca: 'United States / Canada',
              uk: 'United Kingdom',
              jp: 'Japan',
              kr: 'South Korea',
              sg: 'Singapore',
              au: 'Australia',
              de: 'Germany',
              fr: 'France',
              it: 'Italy',
              ru: 'Russia',
              in: 'India',
              br: 'Brazil',
              es: 'Spain',
              nl: 'Netherlands',
              ch: 'Switzerland',
              se: 'Sweden',
              my: 'Malaysia',
              th: 'Thailand',
              vn: 'Vietnam',
              id: 'Indonesia',
              ph: 'Philippines'
          },
          plateProvinces: ['京', '津', '沪', '渝', '冀', '豫', '云', '辽', '黑', '湘', '皖', '鲁', '新', '苏', '浙', '赣', '鄂', '桂', '甘', '晋', '蒙', '陕', '吉', '闽', '贵', '粤', '川', '青', '藏', '琼', '宁', '港', '澳', '台'],
          bankCardTypes: {
              unionpay: 'UnionPay'
          },
          genders: {
              female: 'Female',
              male: 'Male'
          },
          regions: {
              '11': 'Beijing',
              '12': 'Tianjin',
              '13': 'Hebei',
              '14': 'Shanxi',
              '15': 'Inner Mongolia',
              '21': 'Liaoning',
              '22': 'Jilin',
              '23': 'Heilongjiang',
              '31': 'Shanghai',
              '32': 'Jiangsu',
              '33': 'Zhejiang',
              '34': 'Anhui',
              '35': 'Fujian',
              '36': 'Jiangxi',
              '37': 'Shandong',
              '41': 'Henan',
              '42': 'Hubei',
              '43': 'Hunan',
              '44': 'Guangdong',
              '45': 'Guangxi',
              '46': 'Hainan',
              '50': 'Chongqing',
              '51': 'Sichuan',
              '52': 'Guizhou',
              '53': 'Yunnan',
              '54': 'Tibet',
              '61': 'Shaanxi',
              '62': 'Gansu',
              '63': 'Qinghai',
              '64': 'Ningxia',
              '65': 'Xinjiang',
              '71': 'Taiwan',
              '81': 'Hong Kong',
              '82': 'Macao'
          },
          unknownRegion: 'Unknown Region'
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
          import: crudImport.en,
          queryView: queryView.en,
          excel: {
              name: 'File Name',
              type: 'Data Scope',
              typeDic: {
                  true: 'Current Page',
                  false: 'Selected Rows'
              },
              prop: 'Field',
              params: 'Export Item',
              paramsDic: {
                  header: 'Header',
                  data: 'Data Source',
                  headers: 'Complex Header',
                  sum: 'Summary'
              }
          },
          filter: {
              addBtn: 'Add Condition',
              clearBtn: 'Clear',
              resetBtn: 'Reset',
              cancelBtn: 'Cancel',
              submitBtn: 'Confirm'
          },
          column: {
              name: 'Column',
              hide: 'Hide',
              fixed: 'Fixed',
              filters: 'Filter',
              sortable: 'Sort',
              index: 'Index',
              width: 'Width',
              reset: 'Reset Columns',
              all: 'All',
              restore: 'Restore Defaults',
              cancel: 'Cancel',
              confirm: 'Confirm',
              fixedLeft: 'Fix to Left',
              fixedRight: 'Fix to Right'
          },
          emptyText: 'No Data',
          tipStartTitle: 'Selected',
          tipEndTitle: 'item(s)',
          editTitle: 'Edit',
          copyTitle: 'Copy',
          addTitle: 'Add',
          viewTitle: 'View',
          filterTitle: 'Filter Conditions',
          showTitle: 'Column Settings',
          menu: 'Actions',
          addBtn: 'Add',
          show: 'Show',
          hide: 'Hide',
          open: 'Expand',
          shrink: 'Collapse',
          printBtn: 'Print',
          refreshBtn: 'Refresh',
          columnBtn: 'Column Settings',
          filterBtn: 'Filter',
          gridBtn: 'Card View',
          mockBtn: 'Mock',
          excelBtn: 'Export',
          updateBtn: 'Update',
          cancelBtn: 'Cancel',
          searchBtn: 'Search',
          emptyBtn: 'Reset',
          menuBtn: 'Menu',
          saveBtn: 'Save',
          viewBtn: 'View',
          editBtn: 'Edit',
          copyBtn: 'Copy',
          delBtn: 'Delete'
      }
  };

  return en;

})();
  global.AVUE_LANG = global.AVUE_LANG || {};
  global.AVUE_LANG["en"] = locale;
  global["avueLocaleEn"] = locale;
  global["en"] = locale;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
