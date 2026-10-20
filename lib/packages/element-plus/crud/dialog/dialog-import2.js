/*! Avue.js v3.10.0 | (c) 2017-2026 Smallwei | Released under the MIT License. */
'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var src_core_locale = require('../../../../src/core/locale.js');
var src_core_model = require('../../../../src/core/model.js');
var src_core_crudValidation = require('../../../../src/core/crud-validation.js');
var src_core_crudImport = require('../../../../src/core/crud-import.js');

var script = {
  name: "avue-crud-import",
  mixins: [src_core_locale.default],
  inject: ["crud"],
  data() {
    return {
      visible: false,
      step: 0,
      filename: "",
      sheet: null,
      sheetOptions: null,
      mapping: [],
      preview: [],
      error: "",
      page: 1,
      pageSize: 10,
      excludeInvalid: false,
      parsing: false,
      validating: false,
      submitting: false,
      operation: 0,
      importUnmounted: false,
      validationContext: null,
      previewContext: null,
      columns: [],
    };
  },
  computed: {
    importOptions() {
      return this.crud.tableOption.importOptions || {};
    },
    readOptions() {
      const { headerRow, sheetName, sheetIndex, maxRows, maxFileSize } = this.importOptions;
      return { headerRow, sheetName, sheetIndex, maxRows, maxFileSize };
    },
    busy() {
      return this.parsing || this.validating || this.submitting;
    },
    mappingRows() {
      return this.sheet ? this.sheet.headers.map((source, index) => ({
        index, source, sample: this.sheet.rows[0].values[source],
      })) : [];
    },
    previewColumns() {
      return this.columns.filter(column => this.mapping.includes(column.prop));
    },
    previewPage() {
      return this.preview.slice((this.page - 1) * this.pageSize, this.page * this.pageSize);
    },
    invalidCount() {
      return this.preview.filter(item => item.errors.length).length;
    },
    summary() {
      return this.t("crud.import.summary", {
        total: this.preview.length,
        valid: this.preview.length - this.invalidCount,
        invalid: this.invalidCount,
      });
    },
    canSubmit() {
      return !this.busy && this.preview.length > this.invalidCount &&
        (!this.invalidCount || this.excludeInvalid) && this.contextMatches(this.previewContext);
    },
    schemaInputs() {
      return {
        columns: this.getColumnSource(), dictionaries: this.crud.DIC, options: this.importOptions,
        props: this.crud.tableOption.props, mapping: this.mapping,
      };
    },
  },
  watch: {
    readOptions: {
      deep: true,
      handler(value) {
        if (this.visible && this.sheet && !this.submitting && !src_core_model.isModelEqual(value, this.sheetOptions)) this.invalidateFile();
      },
    },
    schemaInputs: {
      deep: true,
      immediate: true,
      handler() {
        this.columns = src_core_crudValidation.getCrudDataColumns(this.getColumnSource());
        if (!this.visible || this.submitting) return;
        if ((this.validationContext && !this.contextMatches(this.validationContext)) ||
            (this.previewContext && !this.contextMatches(this.previewContext))) this.invalidatePreview();
      },
    },
  },
  methods: {
    getColumnSource() {
      return this.crud.tableOption.column === undefined ? this.crud.propOption : (this.crud.tableOption.column || []);
    },
    getValidationInputs() {
      const dictionaries = {};
      this.mapping.forEach(prop => {
        if (prop && Object.prototype.hasOwnProperty.call(this.crud.DIC || {}, prop)) dictionaries[prop] = this.crud.DIC[prop];
      });
      return {
        columnSource: this.getColumnSource(),
        columns: src_core_crudValidation.getCrudDataColumns(this.getColumnSource()), dictionaries,
        options: this.crud.tableOption.importOptions || {},
        props: this.crud.tableOption.props, mapping: this.mapping,
      };
    },
    invalidateFile() {
      this.invalidate();
      this.sheet = null;
      this.sheetOptions = null;
      this.mapping = [];
      this.clearPreview();
      this.step = 0;
      this.error = this.t("crud.import.fileOptionsChanged");
    },
    contextMatches(context) {
      return !!context && src_core_model.isModelEqual(context, this.getValidationInputs());
    },
    invalidatePreview() {
      this.invalidate();
      this.clearPreview();
      if (this.sheet) this.step = 1;
      this.error = this.t("crud.import.contextChanged");
    },
    invalidate() {
      this.operation += 1;
      this.parsing = false;
      this.validating = false;
      this.submitting = false;
    },
    isCurrent(operation) {
      return !this.importUnmounted && this.visible && operation === this.operation;
    },
    handleShow() {
      this.invalidate();
      this.step = 0;
      this.filename = "";
      this.sheet = null;
      this.sheetOptions = null;
      this.mapping = [];
      this.clearPreview();
      this.visible = true;
    },
    handleClose(done) {
      this.invalidate();
      this.visible = false;
      if (typeof done === "function") done();
    },
    clearPreview() {
      this.preview = [];
      this.excludeInvalid = false;
      this.page = 1;
      this.error = "";
      this.validationContext = null;
      this.previewContext = null;
    },
    previous() {
      this.step -= 1;
      this.error = "";
    },
    displayValue(value) {
      if (value === null || value === undefined) return "";
      return typeof value === "object" ? JSON.stringify(value) : String(value);
    },
    issueText(issue) {
      const column = this.columns.find(item => item.prop === issue.prop);
      const label = column ? (column.label || column.prop) + ": " : "";
      return label + (issue.message || this.t("crud.import." + (issue.code || "invalidValue"), issue.params));
    },
    errorText(error, fallback) {
      if (error instanceof src_core_crudImport.CrudImportError) return this.t("crud.import." + error.code, error.params);
      const detail = error && error.message ? error.message : (typeof error === "string" ? error : "");
      if (fallback === "parseFailed" && /xlsx|filereader/i.test(detail)) return this.t("crud.import.readerUnavailable");
      return this.t("crud.import." + fallback) + (detail ? " " + detail : "");
    },
    isMappedElsewhere(prop, index) {
      return this.mapping.some((value, position) => position !== index && value === prop);
    },
    async handleFileChange(upload) {
      const file = (upload && upload.raw) || upload || {};
      this.invalidate();
      const operation = this.operation;
      this.step = 0;
      this.sheet = null;
      this.sheetOptions = null;
      this.mapping = [];
      this.filename = file.name || "";
      this.clearPreview();
      this.parsing = true;
      const readOptions = src_core_model.cloneModel(this.readOptions);
      try {
        src_core_crudImport.validateCrudImportFileSize(file, readOptions);
        if (!this.$Export || typeof this.$Export.xlsx !== "function") throw new src_core_crudImport.CrudImportError("readerUnavailable");
        const parsed = await this.$Export.xlsx(file, {
          ...readOptions, raw: true, defval: "",
        });
        if (!this.isCurrent(operation)) return;
        if (!src_core_model.isModelEqual(readOptions, this.readOptions)) throw new src_core_crudImport.CrudImportError("fileOptionsChanged");
        this.sheet = src_core_crudImport.normalizeCrudImport(parsed, readOptions);
        this.sheetOptions = readOptions;
        this.mapping = src_core_crudImport.autoMapCrudImport(this.sheet.headers, this.columns);
      } catch (error) {
        if (this.isCurrent(operation)) this.error = this.errorText(error, "parseFailed");
      } finally {
        if (this.isCurrent(operation)) this.parsing = false;
      }
    },
    async validateRows() {
      if (!this.sheet || this.busy) return;
      if (!src_core_model.isModelEqual(this.sheetOptions, this.readOptions)) {
        this.invalidateFile();
        return;
      }
      const operation = ++this.operation;
      this.clearPreview();
      const context = src_core_model.cloneModel(this.getValidationInputs());
      this.validationContext = context;
      this.validating = true;
      try {
        const preview = await src_core_crudImport.previewCrudImport(this.sheet, src_core_model.cloneModel(this.mapping), context.columns, context.dictionaries, {
          ...context.options, filename: this.filename, props: context.props,
          requiredMessage: column => this.t("crud.import.required", { field: column.label || column.prop }),
          isCurrent: () => this.isCurrent(operation) && this.contextMatches(context),
        });
        if (!this.isCurrent(operation)) return;
        if (!this.contextMatches(context)) {
          this.invalidatePreview();
          return;
        }
        this.preview = preview;
        this.previewContext = context;
        this.validationContext = null;
        this.step = 2;
      } catch (error) {
        if (this.isCurrent(operation)) {
          if (!this.contextMatches(context)) this.invalidatePreview();
          else this.error = this.errorText(error, "validationFailed");
        }
      } finally {
        if (this.isCurrent(operation)) this.validating = false;
      }
    },
    submitImport() {
      if (this.submitting) return;
      if (this.sheet && !src_core_model.isModelEqual(this.sheetOptions, this.readOptions)) {
        this.invalidateFile();
        return;
      }
      if (this.previewContext && !this.contextMatches(this.previewContext)) {
        this.invalidatePreview();
        return;
      }
      if (!this.canSubmit) return;
      const operation = ++this.operation;
      this.submitting = true;
      this.error = "";
      const rows = this.preview.filter(item => !item.errors.length).map(item => src_core_model.cloneModel(item.row));
      const context = {
        filename: this.filename,
        sheetName: this.sheet.sheetName,
        mapping: this.sheet.headers.map((source, index) => ({ source, target: this.mapping[index] || "" })).filter(item => item.target),
      };
      let settled = false;
      const done = result => {
        if (settled) return;
        settled = true;
        if (!this.isCurrent(operation)) return;
        this.handleClose();
        this.crud.$emit("import-success", src_core_model.cloneModel(rows), result, src_core_model.cloneModel(context));
      };
      const fail = error => {
        if (settled) return;
        settled = true;
        if (!this.isCurrent(operation)) return;
        this.submitting = false;
        this.error = this.errorText(error, "submitFailed");
      };
      try {
        const method = this.crud.tableOption.importMethod;
        if (typeof method === "function") {
          Promise.resolve().then(() => {
            if (!this.isCurrent(operation)) return;
            if (!this.contextMatches(this.previewContext)) {
              fail(new src_core_crudImport.CrudImportError("contextChanged"));
              return;
            }
            return method(src_core_model.cloneModel(rows), src_core_model.cloneModel(context));
          }).then(done).catch(fail);
        } else {
          const listener = this.crud.$.vnode.props && this.crud.$.vnode.props.onImportSubmit;
          if (!(typeof listener === "function" || (Array.isArray(listener) && listener.some(item => typeof item === "function")))) {
            fail(new src_core_crudImport.CrudImportError("noHandler"));
            return;
          }
          this.crud.$emit("import-submit", src_core_model.cloneModel(rows), done, fail, src_core_model.cloneModel(context));
        }
      } catch (error) {
        fail(error);
      }
    },
  },
  beforeUnmount() {
    this.importUnmounted = true;
    this.invalidate();
  },
};

exports.default = script;
