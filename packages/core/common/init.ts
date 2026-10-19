import {
  sendDic, loadDic, loadCascaderDic, loadLocalDic,
  getRowDicRequests, isRowDicColumn, normalizeDicData,
} from 'core/dic';
import { DIC_PROPS } from 'global/variable';
import slot from 'core/slot';
import { validateOption, warnOption } from 'core/option';

interface DicRequestState {
  active: Set<string>;
  sequence: Record<string, number>;
  revision: Record<string, number>;
  unmounted: boolean;
}

const dicRequestStates = new WeakMap<object, DicRequestState>();

const getDicRequestState = (safe: object) => {
  let state = dicRequestStates.get(safe);
  if (!state) {
    state = {
      active: new Set(),
      sequence: {},
      revision: {},
      unmounted: false,
    };
    dicRequestStates.set(safe, state);
  }
  return state;
};

export default function (name: string) {
  return {
    mixins: [slot],
    emits: ['update:modelValue', 'change', 'dic-error'],
    props: {
      tableData: {
        type: Object,
        default: () => {
          return {};
        },
      },
      option: {
        type: Object,
        required: true,
        default: () => {
          return {};
        },
      },
    },
    watch: {
      rowDicRequests(requests: any[]) {
        this.handleLoadRowDic(requests);
      },
      propOption: {
        handler(list: any[]) {
          list.forEach((ele) => (this.objectOption[ele.prop] = ele));
        },
        deep: true,
      },
      option: {
        handler() {
          this.init(false);
        },
        deep: true,
      },
    },
    data() {
      return {
        DIC: {},
        cascaderDIC: {},
        rowDIC: new Map(),
        rowDicOverrides: {},
        tableOption: {},
        objectOption: {},
        dicLoading: false,
        dicError: null,
      };
    },
    mounted() {
      getDicRequestState(this).unmounted = false;
      this.init();
    },
    beforeUnmount() {
      const state = getDicRequestState(this);
      state.unmounted = true;
      state.active.clear();
    },
    computed: {
      rowDicColumns() {
        // propOption has resolved cascader parentProp; those columns keep the parent key.
        const columns: Record<string, any>[] = name === 'crud'
          ? this.propOption.filter(isRowDicColumn)
          : [];
        return new Map(columns.map((column) => [column.prop, column]));
      },
      rowDicRequests() {
        if (!this.rowDicColumns.size) return [];
        return getRowDicRequests(
          Array.from(this.rowDicColumns.values()), this.data, this.childrenKey,
        );
      },
      isMobile() {
        return document.body.clientWidth <= 768;
      },
      resultOption() {
        return {
          ...this.tableOption,
          ...{
            column: this.propOption || [],
          },
        };
      },
      rowKey() {
        return this.tableOption.rowKey || DIC_PROPS.rowKey;
      },
      formRules() {
        const result: Record<string, any> = {};
        this.propOption.forEach((ele: any) => {
          if (ele.rules && ele.display !== false) result[ele.prop] = ele.rules;
        });
        return result;
      },
    },
    methods: {
      init(this: any, type?: boolean) {
        const globOption = this.deepClone(this.$AVUE[`${name}Option`]);
        const option = {
          ...globOption,
          ...this.deepClone(this.option),
        };
        this.tableOption = option;
        const componentName =
          name || (this.$options.name || '').replace(/^avue-/, '') || 'component';
        if (
          this.$AVUE.optionValidate !== false &&
          option.optionValidate !== false
        ) {
          warnOption(validateOption(option, componentName), componentName);
        }
        if (name === 'crud' && typeof this.restoreColumnState === 'function') {
          this.restoreColumnState();
        }
        this.handleLocalDic();
        if (type !== false) this.handleLoadDic();
      },
      dicInit(this: any, type: string) {
        if (type === 'cascader') {
          return this.handleLoadCascaderDic();
        } else {
          return this.rowDicColumns.size
            ? Promise.all([this.handleLoadDic(), this.handleLoadRowDic()])
              .then(([result]) => result)
            : this.handleLoadDic();
        }
      },
      updateDic(this: any, prop: string, list?: any[]) {
        if (this.validatenull(prop)) return this.handleLoadDic();
        const column = this.findObject(this.propOption, prop);
        if (!column) return Promise.resolve(null);
        // Invalidate every older load source for this column, without dropping
        // unrelated columns from a pending batch.
        this.invalidateDicRequest(`update:${prop}`, prop);
        const revision = getDicRequestState(this).revision[prop];
        const useRowDic = this.rowDicColumns.has(prop);
        const formatter = column.dicFormatter;
        const callback = (currentList: any[], useFormatter = true) => {
          if (getDicRequestState(this).revision[prop] !== revision) return;
          if (useFormatter) {
            const formatted = currentList.length && typeof formatter === 'function'
              ? formatter(currentList, this.tableForm || this.form)
              : currentList;
            this.DIC[prop] = normalizeDicData(formatted, column.props, column.dataType);
          } else {
            this.DIC[prop] = currentList;
          }
          if (useRowDic) {
            // A pending automatic response must not replace an explicit dictionary.
            this.rowDicOverrides[prop] = this.DIC[prop];
          }
        };
        if (list === undefined && !this.validatenull(column.dicUrl)) {
          if (useRowDic) {
            return this.handleLoadRowDic();
          }
          return this.requestDic(
            {
              column,
            },
            `update:${prop}`,
          ).then((currentList: any[]) => {
            if (currentList) callback(currentList, false);
            return currentList;
          });
        } else {
          callback(list || []);
          return Promise.resolve(list || []);
        }
      },
      handleSetDic(
        this: any,
        list: Record<string, any>,
        res: Record<string, any> = {},
        revisions?: Record<string, number>,
      ) {
        Object.keys(res).forEach((ele) => {
          if (revisions && (revisions[ele] || 0) !==
            (getDicRequestState(this).revision[ele] || 0)) return;
          list[ele] = res[ele];
        });
      },
      handleLocalDic(this: any) {
        const revisions = { ...getDicRequestState(this).revision };
        const localDic = loadLocalDic(this.resultOption);
        this.handleSetDic(this.DIC, localDic.data);
        return this.runDicRequest(
          'local-dic',
          () => localDic.pending,
          (result: Record<string, any>) => {
            this.handleSetDic(this.DIC, result, revisions);
          },
        );
      },
      handleLoadDic(this: any) {
        const revisions = { ...getDicRequestState(this).revision };
        return this.runDicRequest(
          'dic',
          () => loadDic(this.resultOption, this, this.rowDicColumns.size > 0),
          (result: Record<string, any>) => {
            this.handleSetDic(this.DIC, result, revisions);
          },
        );
      },
      getRowDic(this: any, row: any, column: any) {
        if (this.rowDicColumns.has(column.prop)) {
          if (Object.prototype.hasOwnProperty.call(this.rowDicOverrides, column.prop)) {
            return this.rowDicOverrides[column.prop];
          }
          return this.rowDIC.get(row)?.[column.prop];
        }
        const cascader = (this.cascaderDIC[row.$index] || {})[column.prop];
        return column.parentProp ? cascader : cascader || this.DIC[column.prop];
      },
      handleLoadRowDic(this: any, requests = this.rowDicRequests) {
        const revisions = { ...getDicRequestState(this).revision };
        // Drop the previous page immediately; late responses are guarded by runDicRequest.
        this.rowDIC = new Map();
        this.rowDicOverrides = {};
        return this.runDicRequest(
          'row-dic',
          () => Promise.all(requests.map((request: any) => {
            const { column, value, empty } = request;
            return (empty ? Promise.resolve([]) : sendDic({
              column,
              value,
              form: this.deepClone(request.form),
              dataType: column.dataType,
            }, this)).then((data: any[]) => ({ ...request, data }));
          })),
          (result: any[]) => {
            const dictionaries = new Map();
            result.forEach(({ form, column, data }) => {
              if ((revisions[column.prop] || 0) !==
                (getDicRequestState(this).revision[column.prop] || 0)) return;
              if (!dictionaries.has(form)) dictionaries.set(form, {});
              dictionaries.get(form)[column.prop] = data;
            });
            this.rowDIC = dictionaries;
          },
        );
      },
      handleLoadCascaderDic(this: any) {
        const revisions = { ...getDicRequestState(this).revision };
        return this.runDicRequest(
          'cascader',
          () => loadCascaderDic(this.propOption, this),
          (result: Record<string, any>) => {
            Object.keys(result).forEach((index) => {
              if (!this.cascaderDIC[index]) this.cascaderDIC[index] = {};
              this.handleSetDic(this.cascaderDIC[index], result[index], revisions);
            });
          },
        );
      },
      requestDic(
        this: any,
        params: Record<string, any>,
        requestType = 'manual',
      ) {
        const column = params.column || {};
        const form = params.form || this.tableForm || this.form || {};
        const prop = column.prop || params.name;
        const revision = getDicRequestState(this).revision[prop] || 0;
        const requestParams = this.deepClone({
          ...params,
          form,
          value: params.value === undefined ? form[column.parentProp || prop] : params.value,
          dataType: params.dataType === undefined ? column.dataType : params.dataType,
        });
        // Capture the form and column configuration before another model update.
        return this.runDicRequest(
          requestType,
          () => sendDic(requestParams, this),
          undefined,
          () => !prop || (getDicRequestState(this).revision[prop] || 0) === revision,
        );
      },
      invalidateDicRequest(this: any, requestType: string, prop?: string) {
        const state = getDicRequestState(this);
        state.sequence[requestType] = (state.sequence[requestType] || 0) + 1;
        if (prop) state.revision[prop] = (state.revision[prop] || 0) + 1;
        state.active.forEach((token) => {
          if (token.startsWith(`${requestType}:`)) state.active.delete(token);
        });
        if (!state.unmounted) this.dicLoading = state.active.size > 0;
      },
      runDicRequest(
        this: any,
        requestType: string,
        request: () => Promise<any>,
        apply?: (result: any) => void,
        isValid?: () => boolean,
      ) {
        const state = getDicRequestState(this);
        if (state.unmounted) return Promise.resolve(null);
        this.invalidateDicRequest(requestType);
        const requestId = state.sequence[requestType];
        const token = `${requestType}:${requestId}`;
        state.active.add(token);
        this.dicLoading = true;
        this.dicError = null;

        const isCurrent = () =>
          !state.unmounted && state.sequence[requestType] === requestId &&
          (!isValid || isValid());

        return Promise.resolve()
          .then(() => isCurrent() ? request() : null)
          .then((result) => {
            if (!isCurrent()) return null;
            if (apply) apply(result);
            return result;
          })
          .catch((error) => {
            if (isCurrent()) {
              this.dicError = error;
              this.$emit('dic-error', {
                type: requestType,
                error,
              });
            }
            return null;
          })
          .finally(() => {
            state.active.delete(token);
            if (!state.unmounted) {
              this.dicLoading = state.active.size > 0;
            }
          });
      },
    },
  };
}
