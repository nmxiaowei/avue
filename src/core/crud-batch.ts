import get from 'lodash/get';
import set from 'lodash/set';
import toPath from 'lodash/toPath';
import { cloneModel } from './model';
import { getCrudDataColumns, validateCrudRow } from './crud-validation';

type Row = Record<string, any>;
export type BatchKey = string | number | boolean;
export interface BatchEntry {
  key: BatchKey;
  index: number;
  original: Row;
}
export interface BatchPreview extends BatchEntry {
  row: Row;
  errors: { prop: string; message: string }[];
}
export interface BatchFailure {
  key: BatchKey;
  message: string;
}

export class CrudBatchError extends Error {
  code: string;
  index?: number;
  constructor(code: string, index?: number) {
    super(code);
    this.code = code;
    this.index = index;
  }
}

// Keys stay in their original type: server failure key "1" cannot match row 1.
export const snapshotBatchRows = (rows: Row[], rowKey = 'id'): BatchEntry[] => {
  if (!Array.isArray(rows) || !rows.length) throw new CrudBatchError('noSelection');
  const keys = new Set<BatchKey>();
  return rows.map((row, index) => {
    const key = row && row[rowKey];
    if (key === undefined || key === null || key === '') throw new CrudBatchError('missingKey', index);
    if (!['string', 'number', 'boolean'].includes(typeof key) ||
        (typeof key === 'number' && !Number.isFinite(key))) throw new CrudBatchError('invalidKey', index);
    if (keys.has(key)) throw new CrudBatchError('duplicateKey', index);
    keys.add(key);
    return { key, index, original: cloneModel(row) };
  });
};

export const getBatchEditColumns = (columns: Row[], rowKey = 'id'): Row[] =>
  getCrudDataColumns(columns, 'batch').filter(column =>
    column.prop !== rowKey && (!column.bind || toPath(column.bind)[0] !== rowKey) &&
    !['dynamic', 'upload', 'map', 'input-map', 'table', 'input-table'].includes(column.type) &&
    !column.component && !column.render && !column.renderForm && column.batchEdit !== false);

const selectedColumns = (columns: Row[], props: string[]) => {
  const selected = new Set(props);
  const result = columns.filter(column => selected.has(column.prop));
  if (!result.length) throw new CrudBatchError('noFields');
  if (result.length !== selected.size) throw new CrudBatchError('invalidFields');
  const destinations: string[][] = [];
  const overlaps = (left: string[], right: string[]) =>
    left.slice(0, Math.min(left.length, right.length)).every((part, index) => part === right[index]);
  result.forEach(column => {
    const writes = [[column.prop]];
    if (column.bind) {
      const bound = toPath(column.bind);
      if (!(bound.length === 1 && bound[0] === column.prop)) writes.push(bound);
    }
    writes.forEach((path, position) => {
      if (destinations.some(previous => overlaps(previous, path)) ||
          writes.slice(0, position).some(previous => overlaps(previous, path))) {
        throw new CrudBatchError('invalidFields');
      }
    });
    destinations.push(...writes);
  });
  return result;
};

export const createBatchPatch = (values: Row, props: string[], columns: Row[]): Row => {
  const patch: Row = {};
  selectedColumns(columns, props).forEach(column => {
    if (!Object.prototype.hasOwnProperty.call(values, column.prop)) {
      throw new CrudBatchError('missingValue');
    }
    const value = cloneModel(values[column.prop]);
    Object.defineProperty(patch, column.prop, { value, enumerable: true, configurable: true, writable: true });
    if (column.bind) set(patch, toPath(column.bind), cloneModel(value));
  });
  return patch;
};

export const mergeBatchRow = (original: Row, patch: Row, props: string[], columns: Row[]): Row => {
  const row = cloneModel(original);
  selectedColumns(columns, props).forEach(column => {
    row[column.prop] = cloneModel(patch[column.prop]);
    if (column.bind) set(row, toPath(column.bind), cloneModel(patch[column.prop]));
    delete row[`$${column.prop}`];
  });
  return row;
};

// Validate complete merged rows against every eligible writable column. Rules
// can inspect unchanged fields through async-validator's source argument.
export const previewBatchRows = async (
  entries: BatchEntry[], values: Row, props: string[], columns: Row[], validationColumns = columns,
  validationOptions: {
    requiredMessage?: (column: Row) => string;
    concurrency?: number;
    isCurrent?: () => boolean;
  } = {},
): Promise<{ patch: Row; rows: BatchPreview[] }> => {
  const patch = createBatchPatch(values, props, columns);
  const configured = validationOptions.concurrency;
  const concurrency = typeof configured === 'number' && Number.isFinite(configured) && configured > 0
    ? Math.max(1, Math.floor(configured)) : 4;
  const isCurrent = validationOptions.isCurrent || (() => true);
  const rows: BatchPreview[] = new Array(entries.length);
  let nextIndex = 0;
  const validateNext = async () => {
    while (isCurrent() && nextIndex < entries.length) {
      const index = nextIndex++;
      const entry = entries[index];
      const row = mergeBatchRow(entry.original, patch, props, columns);
      const errors = await validateCrudRow(cloneModel(row), validationColumns, validationOptions);
      // Existing validators may finish after cancellation, but must not start
      // the next row or publish results into a newer preview.
      if (!isCurrent()) return;
      rows[index] = { ...cloneModel(entry), row, errors };
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, validateNext));
  return { patch, rows: rows.filter(Boolean) };
};

export const resolveBatchResult = (entries: BatchEntry[], result?: any) => {
  const raw = result?.failures === undefined ? [] : result.failures;
  if (!Array.isArray(raw)) throw new CrudBatchError('invalidResponse');
  const available = new Map(entries.map(entry => [entry.key, entry]));
  const seen = new Set<BatchKey>();
  const failures: BatchFailure[] = raw.map(failure => {
    if (!failure || !available.has(failure.key) || seen.has(failure.key)) {
      throw new CrudBatchError('invalidResponse');
    }
    seen.add(failure.key);
    return { key: failure.key, message: failure.message == null ? '' : String(failure.message) };
  });
  return {
    failures,
    pending: entries.filter(entry => seen.has(entry.key)).map(entry => cloneModel(entry)),
    succeeded: entries.filter(entry => !seen.has(entry.key)).map(entry => entry.key),
  };
};

export const batchDisplayValue = (row: Row, column: Row): string => {
  const value = column.bind ? get(row, toPath(column.bind)) : row[column.prop];
  if (value === undefined || value === null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};
