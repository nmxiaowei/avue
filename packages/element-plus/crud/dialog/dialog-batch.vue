<template>
  <el-dialog
    v-model="box"
    :title="t('crud.batch.title')"
    :width="crud.isMobile ? '100%' : '860px'"
    :append-to-body="$AVUE.appendToBody"
    :close-on-click-modal="!busy"
    :before-close="handleClose"
    class="avue-dialog"
    destroy-on-close
  >
    <div class="avue-crud-batch" v-if="box">
      <p>{{ t('crud.batch.selected', { count: selectedCount }) }} · {{ t('crud.batch.pending', { count: entries.length }) }}</p>
      <el-alert v-if="errorCode" :title="errorMessage" type="error" :closable="false" show-icon />
      <template v-if="entries.length && columns.length">
        <el-form :label-position="crud.isMobile ? 'top' : 'left'" label-width="150px">
          <el-form-item :label="t('crud.batch.fields')">
            <el-select
              :model-value="selectedProps"
              @update:model-value="handleFieldsChange"
              :disabled="busy || validating || retryLocked || schemaStale"
              multiple
              collapse-tags
              collapse-tags-tooltip
              style="width: 100%"
            >
              <el-option v-for="column in columns" :key="column.prop" :value="column.prop" :label="column.label || column.prop" />
            </el-select>
          </el-form-item>
        </el-form>
        <p class="avue-crud-batch__tip">{{ t(retryLocked ? 'crud.batch.locked' : 'crud.batch.fieldsTip') }}</p>
        <avue-form
          v-if="selectedProps.length"
          :key="JSON.stringify(selectedProps)"
          :model-value="patchForm"
          @update:model-value="handlePatchChange"
          :option="formOption"
        />
        <el-alert v-if="retryLocked" :title="t('crud.batch.partial')" type="warning" :closable="false" />
        <el-table v-if="failures.length" :data="failures" :row-key="rowIdentity" :size="crud.size" class="avue-crud-batch__table">
          <el-table-column prop="key" :label="t('crud.batch.key')" min-width="120" />
          <el-table-column :label="t('crud.batch.failures')" min-width="220">
            <template #default="scope">{{ scope.row.message || t('crud.batch.failed') }}</template>
          </el-table-column>
        </el-table>
        <el-table v-if="preview.length" :data="preview" :row-key="rowIdentity" :size="crud.size" class="avue-crud-batch__table" max-height="360">
          <el-table-column type="expand">
            <template #default="scope">
              <div class="avue-crud-batch__details">
                <strong>{{ t('crud.batch.details') }}</strong>
                <pre>{{ formatRow(scope.row.row) }}</pre>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="key" :label="t('crud.batch.key')" min-width="120" />
          <el-table-column v-for="column in chosenColumns" :key="column.prop" :label="column.label || column.prop" min-width="140">
            <template #default="scope">{{ displayValue(scope.row.row, column) }}</template>
          </el-table-column>
          <el-table-column :label="t('crud.batch.status')" min-width="230">
            <template #default="scope">
              <ul v-if="scope.row.errors.length" class="avue-crud-batch__errors">
                <li v-for="(error, index) in scope.row.errors" :key="`${error.prop}:${index}`">{{ fieldLabel(error.prop) }}: {{ error.message }}</li>
              </ul>
              <el-tag v-else type="success">{{ t('crud.batch.valid') }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
      </template>
    </div>
    <template #footer>
      <div class="avue-crud-batch__footer">
        <el-button :size="crud.size" @click="handleClose()">{{ t('crud.batch.cancel') }}</el-button>
        <el-button :size="crud.size" :loading="validating" :disabled="busy || schemaStale || !selectedProps.length || !entries.length" @click="handlePreview">
          {{ t('crud.batch.preview') }}
        </el-button>
        <el-button type="primary" :size="crud.size" :loading="busy" :disabled="validating || !previewReady || hasValidationErrors" @click="handleSubmit">
          {{ t(failures.length ? 'crud.batch.retry' : 'crud.batch.submit') }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script>
import locale from 'core/locale';
import { cloneModel, isModelEqual } from 'core/model';
import { formInitVal } from 'core/dataformat';
import { uuid } from 'utils/util';
import {
  snapshotBatchRows, getBatchEditColumns, previewBatchRows,
  resolveBatchResult, batchDisplayValue, CrudBatchError,
} from 'core/crud-batch';

export default {
  name: 'avue-crud-batch',
  mixins: [locale],
  inject: ['crud'],
  data() {
    return {
      box: false,
      columns: [],
      entries: [],
      selectedCount: 0,
      selectedProps: [],
      patchForm: {},
      preparedPatch: {},
      preview: [],
      previewReady: false,
      failures: [],
      retryLocked: false,
      errorCode: '',
      errorDetail: '',
      busy: false,
      validating: false,
      revision: 0,
      attempt: 0,
      batchId: '',
      batchRowKey: 'id',
      disposed: false,
      schemaContext: null,
      schemaStale: false,
    };
  },
  computed: {
    sourceColumns() {
      return this.crud.tableOption.column || this.crud.columnOption || this.crud.propOption || [];
    },
    schemaInputs() {
      return { columns: this.sourceColumns, dictionaries: this.crud.DIC,
        props: this.crud.tableOption.props, rowKey: this.crud.rowKey };
    },
    chosenColumns() {
      return this.columns.filter(column => this.selectedProps.includes(column.prop));
    },
    formOption() {
      return {
        submitBtn: false, emptyBtn: false, menuBtn: false, span: 12, filterNull: false,
        labelWidth: this.crud.tableOption.labelWidth || 120,
        props: cloneModel(this.schemaContext && this.schemaContext.props || {}),
        disabled: this.busy || this.validating || this.retryLocked || this.schemaStale,
        column: this.chosenColumns.map(column => {
          const field = cloneModel(column);
          // The patch editor cannot validate or mutate an unselected row field.
          ['rules', 'required', 'bind', 'control', 'cascader', 'value', 'editDisplay', 'display'].forEach(key => delete field[key]);
          if (this.crud.DIC && Object.prototype.hasOwnProperty.call(this.crud.DIC, field.prop)) {
            field.dicData = cloneModel(this.crud.DIC[field.prop]);
            delete field.dicUrl;
          }
          return field;
        }),
      };
    },
    hasValidationErrors() {
      return this.preview.some(entry => entry.errors.length > 0);
    },
    errorMessage() {
      const message = this.t(`crud.batch.${this.errorCode}`, { rowKey: this.batchRowKey });
      return this.errorDetail ? `${message} ${this.errorDetail}` : message;
    },
  },
  watch: {
    schemaInputs: {
      deep: true,
      handler() {
        if (this.box && this.schemaContext) this.checkSchema();
      },
    },
    box(value) {
      if (!value) this.invalidate();
    },
  },
  methods: {
    displayValue: batchDisplayValue,
    getValidationContext() {
      const rowKey = this.crud.rowKey || 'id';
      const columns = getBatchEditColumns(this.sourceColumns, rowKey);
      const dictionaries = {};
      columns.forEach(column => {
        if (this.crud.DIC && Object.prototype.hasOwnProperty.call(this.crud.DIC, column.prop)) {
          dictionaries[column.prop] = cloneModel(this.crud.DIC[column.prop]);
        }
      });
      return { rowKey, columns, dictionaries, props: cloneModel(this.crud.tableOption.props || {}) };
    },
    rowIdentity(entry) {
      return `${typeof entry.key}:${String(entry.key)}`;
    },
    fieldLabel(prop) {
      const column = this.columns.find(field => field.prop === prop || field.bind === prop);
      return column ? column.label || prop : prop;
    },
    formatRow(row) {
      return JSON.stringify(row, null, 2);
    },
    invalidate() {
      this.revision++;
      this.busy = false;
      this.validating = false;
    },
    invalidateSchema(context) {
      const blocked = this.schemaStale || this.retryLocked || this.busy || context.rowKey !== this.batchRowKey;
      const hadDraft = this.selectedProps.length || this.previewReady || this.validating || this.busy;
      this.invalidate();
      this.preview = [];
      this.previewReady = false;
      this.preparedPatch = {};
      this.schemaStale = blocked;
      this.schemaContext = cloneModel(context);
      if (!blocked) {
        this.columns = cloneModel(context.columns);
        this.selectedProps = [];
        this.patchForm = {};
        this.failures = [];
      }
      this.errorCode = blocked ? 'settingsChangedRetry' : !this.columns.length ? 'noColumns' : hadDraft ? 'settingsChanged' : '';
      this.errorDetail = '';
    },
    checkSchema() {
      if (this.schemaStale) return false;
      const context = this.getValidationContext();
      if (this.schemaContext && isModelEqual(context, this.schemaContext)) return true;
      this.invalidateSchema(context);
      return false;
    },
    handleShow() {
      if (this.box || this.disposed) return;
      this.invalidate();
      this.entries = [];
      this.selectedProps = [];
      this.patchForm = {};
      this.preview = [];
      this.previewReady = false;
      this.preparedPatch = {};
      this.failures = [];
      this.retryLocked = false;
      this.schemaStale = false;
      this.errorCode = '';
      this.errorDetail = '';
      this.attempt = 0;
      this.batchId = uuid();
      this.schemaContext = this.getValidationContext();
      this.batchRowKey = this.schemaContext.rowKey;
      this.selectedCount = (this.crud.tableSelect || []).length;
      this.columns = cloneModel(this.schemaContext.columns);
      this.box = true;
      try {
        this.entries = snapshotBatchRows(this.crud.tableSelect, this.batchRowKey);
        if (!this.columns.length) this.errorCode = 'noColumns';
      } catch (error) {
        this.setError(error);
      }
    },
    setError(error) {
      const known = error instanceof CrudBatchError;
      this.errorCode = known ? error.code : 'requestFailed';
      this.errorDetail = error && !known ? String(error.message || error) : '';
    },
    handleFieldsChange(props) {
      if (this.busy || this.validating || this.retryLocked || this.schemaStale) return;
      this.selectedProps = [...props];
      const values = formInitVal(this.formOption.column);
      this.selectedProps.forEach(prop => {
        if (Object.prototype.hasOwnProperty.call(this.patchForm, prop)) values[prop] = cloneModel(this.patchForm[prop]);
      });
      this.patchForm = cloneModel(values);
      this.clearPreview();
    },
    handlePatchChange(value) {
      if (this.busy || this.validating || this.retryLocked || this.schemaStale || isModelEqual(value, this.patchForm)) return;
      this.patchForm = cloneModel(value);
      this.clearPreview();
    },
    clearPreview() {
      this.revision++;
      this.previewReady = false;
      this.preview = [];
      this.failures = [];
      this.errorCode = '';
      this.errorDetail = '';
    },
    async handlePreview() {
      if (!this.box || this.busy || this.validating || !this.entries.length) return false;
      if (!this.checkSchema()) return false;
      const token = ++this.revision;
      this.validating = true;
      this.previewReady = false;
      this.errorCode = '';
      this.errorDetail = '';
      try {
        const result = await previewBatchRows(
          cloneModel(this.entries), cloneModel(this.patchForm), [...this.selectedProps], this.columns, this.columns,
          {
            requiredMessage: column => this.t('crud.batch.required', { label: column.label || column.prop }),
            concurrency: this.crud.tableOption.batchEditOptions?.validationConcurrency,
            isCurrent: () => this.box && !this.disposed && token === this.revision,
          },
        );
        if (!this.box || this.disposed || token !== this.revision) return false;
        if (!this.checkSchema()) return false;
        this.preview = result.rows;
        this.preparedPatch = result.patch;
        this.previewReady = true;
        if (this.hasValidationErrors) this.errorCode = 'validationFailed';
        return !this.hasValidationErrors;
      } catch (error) {
        if (this.box && !this.disposed && token === this.revision) this.setError(error);
        return false;
      } finally {
        if (token === this.revision) this.validating = false;
      }
    },
    handleSubmit() {
      if (!this.box || this.disposed || this.busy || this.validating || !this.previewReady || this.hasValidationErrors) return;
      if (!this.checkSchema()) return;
      const method = this.crud.tableOption.batchEditMethod;
      const listener = this.crud.$ && this.crud.$.vnode.props && this.crud.$.vnode.props.onBatchSubmit;
      const hasListener = Array.isArray(listener) ? listener.some(item => typeof item === 'function') : typeof listener === 'function';
      if (typeof method !== 'function' && !hasListener) {
        this.errorCode = 'noHandler';
        return;
      }
      const token = ++this.revision;
      this.busy = true;
      this.errorCode = '';
      this.errorDetail = '';
      this.attempt++;
      const submitted = cloneModel(this.entries);
      const context = {
        batchId: this.batchId, rowKey: this.batchRowKey, attempt: this.attempt,
        keys: submitted.map(entry => entry.key), fields: [...this.selectedProps],
        originals: submitted.map(entry => cloneModel(entry.original)),
      };
      const rows = this.preview.map(entry => cloneModel(entry.row));
      const patch = cloneModel(this.preparedPatch);
      let settled = false;
      const isCurrent = () => !settled && this.box && !this.disposed && token === this.revision && this.checkSchema();
      const fail = error => {
        if (!isCurrent()) return;
        settled = true;
        this.busy = false;
        this.setError(error);
        this.failures = submitted.map(entry => ({ key: entry.key, message: this.errorDetail || this.errorMessage }));
      };
      const done = result => {
        if (!isCurrent()) return;
        let outcome;
        try {
          outcome = resolveBatchResult(submitted, result);
        } catch (error) {
          fail(error);
          return;
        }
        settled = true;
        this.busy = false;
        this.entries = outcome.pending;
        this.failures = outcome.failures;
        this.preview = this.preview.filter(entry => outcome.pending.some(pending => pending.key === entry.key));
        if (outcome.succeeded.length) {
          this.retryLocked = true;
          this.crud.$emit('batch-success', cloneModel(result), {
            ...cloneModel(context), successfulKeys: [...outcome.succeeded], failedKeys: outcome.failures.map(item => item.key),
          });
        }
        if (!outcome.pending.length) this.handleClose();
      };
      try {
        if (typeof method === 'function') {
          Promise.resolve(method(cloneModel(rows), cloneModel(patch), cloneModel(context))).then(done).catch(fail);
        } else {
          this.crud.$emit('batch-submit', cloneModel(rows), cloneModel(patch), done, fail, cloneModel(context));
        }
      } catch (error) {
        fail(error);
      }
    },
    handleClose(done) {
      this.invalidate();
      this.box = false;
      if (typeof done === 'function') done();
    },
  },
  beforeUnmount() {
    this.disposed = true;
    this.invalidate();
  },
};
</script>

<style scoped>
.avue-crud-batch__tip { color: var(--el-text-color-secondary); line-height: 1.6; }
.avue-crud-batch__table { width: 100%; margin-top: 16px; }
.avue-crud-batch__errors { margin: 0; padding-left: 18px; color: var(--el-color-danger); overflow-wrap: anywhere; }
.avue-crud-batch__details { padding: 12px; }
.avue-crud-batch__details pre { max-height: 240px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
.avue-crud-batch__footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.avue-crud-batch__footer :deep(.el-button + .el-button) { margin-left: 0; }
</style>
