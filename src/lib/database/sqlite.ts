import initSqlJs from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import type {
  DatabaseField,
  DatabaseProject,
  DatabaseRecord,
  DatabaseRelationship,
  DatabaseTable,
  FieldValue,
  SavedForm,
  SavedQuery,
  SavedReport,
} from './model';

function fieldValueFromSql(value: SqlValue): FieldValue {
  return value instanceof Uint8Array ? `[Binary data: ${value.byteLength} bytes]` : value;
}

const CATALOG_NAME = 'nthuse-database-local-v1';
const CATALOG_STORE = 'databases';
const WORKSPACE_TABLE = '__nthuse_workspace';
const QUERY_TABLE = '__nthuse_saved_queries';
const FORM_TABLE = '__nthuse_forms';
const REPORT_TABLE = '__nthuse_reports';
const SYSTEM_TABLES = new Set([WORKSPACE_TABLE, QUERY_TABLE, FORM_TABLE, REPORT_TABLE]);

type SqlValue = string | number | Uint8Array | null;
type SqlRow = Record<string, SqlValue>;
type SqlResult = { columns: string[]; values: SqlValue[][] };
type SqlStatement = {
  bind(values?: SqlValue[] | Record<string, SqlValue>): void;
  step(): boolean;
  getAsObject(): SqlRow;
  free(): void;
};
type SqlDatabase = {
  run(sql: string, values?: SqlValue[] | Record<string, SqlValue>): void;
  exec(sql: string): SqlResult[];
  prepare(sql: string): SqlStatement;
  export(): Uint8Array;
  close(): void;
};
type SqlModule = { Database: new (bytes?: Uint8Array) => SqlDatabase };
type StoredDatabase = { id: string; name: string; updatedAt: number; bytes: Uint8Array };

let sqlModulePromise: Promise<SqlModule> | undefined;

function sqlModule(): Promise<SqlModule> {
  sqlModulePromise ??= (initSqlJs as unknown as (options: { locateFile: (file: string) => string }) => Promise<SqlModule>)({
    locateFile: () => sqlWasmUrl,
  });
  return sqlModulePromise;
}

function openCatalog(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CATALOG_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(CATALOG_STORE)) database.createObjectStore(CATALOG_STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open Nthuse Database storage.'));
  });
}

async function catalogRequest<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openCatalog();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(CATALOG_STORE, mode);
    const request = run(transaction.objectStore(CATALOG_STORE));
    let result: T;
    request.onsuccess = () => { result = request.result; };
    request.onerror = () => reject(request.error ?? new Error('Could not access Nthuse Database storage.'));
    transaction.oncomplete = () => { database.close(); resolve(result!); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error('Could not save this database on the device.')); };
    transaction.onabort = () => { database.close(); reject(transaction.error ?? new Error('Could not save this database on the device.')); };
  });
}

export type DatabaseCatalogItem = { id: string; name: string; updatedAt: number };

export async function listDatabases(): Promise<DatabaseCatalogItem[]> {
  const database = await openCatalog();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(CATALOG_STORE, 'readonly');
    const request = transaction.objectStore(CATALOG_STORE).openCursor();
    const items: DatabaseCatalogItem[] = [];
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const stored = cursor.value as StoredDatabase;
      items.push({ id: stored.id, name: stored.name, updatedAt: stored.updatedAt });
      cursor.continue();
    };
    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error('Could not list Nthuse databases.'));
    };
    transaction.oncomplete = () => {
      database.close();
      resolve(items.sort((left, right) => right.updatedAt - left.updatedAt));
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not list Nthuse databases.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not list Nthuse databases.'));
    };
  });
}

export async function getStoredDatabaseIds(): Promise<string[]> {
  const keys = await catalogRequest<IDBValidKey[]>('readonly', (store) => store.getAllKeys());
  return keys.map(String);
}

export async function getStoredDatabase(id: string): Promise<StoredDatabase | undefined> {
  return catalogRequest<StoredDatabase | undefined>('readonly', (store) => store.get(id));
}

export async function deleteStoredDatabase(id: string): Promise<void> {
  await catalogRequest('readwrite', (store) => store.delete(id));
}

export class NthuseSqliteDatabase {
  private constructor(readonly db: SqlDatabase, readonly SQL: SqlModule) {}

  static async create(bytes?: Uint8Array): Promise<NthuseSqliteDatabase> {
    const SQL = await sqlModule();
    const db = new SQL.Database(bytes);
    db.run('PRAGMA foreign_keys = ON');
    db.run('PRAGMA busy_timeout = 3000');
    return new NthuseSqliteDatabase(db, SQL);
  }

  run(sql: string, values?: SqlValue[] | Record<string, SqlValue>): void {
    this.db.run(sql, values);
  }

  query(sql: string, values?: SqlValue[] | Record<string, SqlValue>): SqlRow[] {
    const statement = this.db.prepare(sql);
    try {
      if (values) statement.bind(values);
      const rows: SqlRow[] = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  }

  exec(sql: string): SqlResult[] {
    return this.db.exec(sql);
  }

  exportBytes(): Uint8Array {
    return this.db.export();
  }

  close(): void {
    this.db.close();
  }
}

export async function saveStoredDatabase(
  database: NthuseSqliteDatabase,
  project: DatabaseProject,
): Promise<void> {
  const bytes = database.exportBytes();
  await catalogRequest('readwrite', (store) => store.put({
    id: project.id,
    name: project.name,
    updatedAt: project.updatedAt,
    bytes,
  } satisfies StoredDatabase));
}

export async function addStoredDatabase(
  id: string,
  name: string,
  updatedAt: number,
  bytes: Uint8Array,
): Promise<void> {
  await catalogRequest('readwrite', (store) => store.add({ id, name, updatedAt, bytes } satisfies StoredDatabase));
}

export async function reidentifyDatabaseBytes(
  bytes: Uint8Array,
  id: string,
  name: string,
  updatedAt: number,
): Promise<Uint8Array> {
  const database = await NthuseSqliteDatabase.create(bytes);
  try {
    const rows = database.query(`SELECT payload FROM ${quoteIdentifier(WORKSPACE_TABLE)} WHERE key = 'main'`);
    if (rows[0]?.payload) {
      const payload = JSON.parse(String(rows[0].payload)) as Record<string, unknown>;
      payload.id = id;
      payload.name = name;
      payload.updatedAt = updatedAt;
      database.run(`UPDATE ${quoteIdentifier(WORKSPACE_TABLE)} SET name = ?, payload = ? WHERE key = 'main'`, [
        name, JSON.stringify(payload),
      ]);
    } else {
      const project = projectFromDatabase(database, name, id);
      attachProjectMetadata(database, { ...project, id, name, updatedAt });
    }
    return database.exportBytes();
  } finally {
    database.close();
  }
}

function quoteIdentifier(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function sqlType(type: DatabaseField['type']): string {
  if (type === 'auto-number' || type === 'integer' || type === 'yes-no') return 'INTEGER';
  if (type === 'number' || type === 'decimal' || type === 'currency') return 'REAL';
  return 'TEXT';
}

function sqlLiteral(value: FieldValue): string {
  if (value == null) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function fieldChecks(field: DatabaseField): string[] {
  const name = quoteIdentifier(field.name);
  const checks: string[] = [];
  if (field.type === 'yes-no') checks.push(`CHECK (${name} IS NULL OR ${name} IN (0, 1))`);
  if (field.type === 'integer' || field.type === 'auto-number') checks.push(`CHECK (${name} IS NULL OR typeof(${name}) = 'integer')`);
  if (field.type === 'decimal' || field.type === 'number' || field.type === 'currency') checks.push(`CHECK (${name} IS NULL OR typeof(${name}) IN ('integer', 'real'))`);
  if (field.minValue != null) checks.push(`CHECK (${name} IS NULL OR ${name} >= ${field.minValue})`);
  if (field.maxValue != null) checks.push(`CHECK (${name} IS NULL OR ${name} <= ${field.maxValue})`);
  return checks;
}

function tableSql(project: DatabaseProject, table: DatabaseTable): string {
  const columns = table.fields.map((field) => {
    const bits = [quoteIdentifier(field.name), sqlType(field.type)];
    if (field.type === 'auto-number' && field.primaryKey) bits.push('PRIMARY KEY AUTOINCREMENT');
    else if (field.primaryKey) bits.push('PRIMARY KEY');
    if (field.required && !field.primaryKey) bits.push('NOT NULL');
    if (field.unique && !field.primaryKey) bits.push('UNIQUE');
    if (field.defaultValue != null && field.type !== 'auto-number') bits.push(`DEFAULT ${sqlLiteral(field.defaultValue)}`);
    return `${bits.join(' ')}${fieldChecks(field).map((check) => ` ${check}`).join('')}`;
  });

  for (const relationship of project.relationships.filter((item) => item.sourceTableId === table.id)) {
    const sourceField = table.fields.find((item) => item.id === relationship.sourceFieldId);
    const targetTable = project.tables.find((item) => item.id === relationship.targetTableId);
    const targetField = targetTable?.fields.find((item) => item.id === relationship.targetFieldId);
    if (!sourceField || !targetTable || !targetField) throw new Error('A relationship refers to a missing table or field.');
    const unique = relationship.cardinality === 'one-to-one' ? `UNIQUE (${quoteIdentifier(sourceField.name)}), ` : '';
    columns.push(`${unique}FOREIGN KEY (${quoteIdentifier(sourceField.name)}) REFERENCES ${quoteIdentifier(targetTable.name)} (${quoteIdentifier(targetField.name)}) ON UPDATE CASCADE ON DELETE RESTRICT`);
  }

  return `CREATE TABLE ${quoteIdentifier(table.name)} (${columns.join(', ')})`;
}

function schemaPayload(project: DatabaseProject) {
  return {
    id: project.id,
    name: project.name,
    updatedAt: project.updatedAt,
    tables: project.tables.map(({ records: _records, ...table }) => ({ ...table, records: [] })),
    relationships: project.relationships,
    savedQueries: project.savedQueries ?? [],
    forms: project.forms ?? [],
    reports: project.reports ?? [],
  };
}

function schemaSignature(project: DatabaseProject): string {
  return JSON.stringify({
    tables: project.tables.map((table) => ({
      name: table.name,
      fields: table.fields.map(({ name, type, primaryKey, required, unique, defaultValue, minValue, maxValue }) => ({ name, type, primaryKey, required, unique, defaultValue, minValue, maxValue })),
    })),
    relationships: project.relationships,
  });
}

function ensureSystemTables(database: NthuseSqliteDatabase): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS ${quoteIdentifier(WORKSPACE_TABLE)} (
      key TEXT PRIMARY KEY, name TEXT NOT NULL, payload TEXT NOT NULL, schema_signature TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ${quoteIdentifier(QUERY_TABLE)} (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, sql TEXT NOT NULL, definition_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ${quoteIdentifier(FORM_TABLE)} (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, definition_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ${quoteIdentifier(REPORT_TABLE)} (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, definition_json TEXT NOT NULL
    );
  `);
}

function insertRecord(database: NthuseSqliteDatabase, table: DatabaseTable, row: DatabaseRecord): void {
  const fields = table.fields;
  const hasPrimaryKey = fields.some((field) => field.primaryKey);
  const columns = fields.map((field) => quoteIdentifier(field.name));
  const values = fields.map((field) => {
    const value = row.values[field.id] ?? null;
    return field.type === 'yes-no' && value != null ? (value ? 1 : 0) : value as SqlValue;
  });

  if (!hasPrimaryKey && Number.isInteger(Number(row.id)) && Number(row.id) > 0) {
    columns.unshift('rowid');
    values.unshift(Number(row.id));
  }
  const placeholders = columns.map(() => '?').join(', ');
  database.run(`INSERT INTO ${quoteIdentifier(table.name)} (${columns.join(', ')}) VALUES (${placeholders})`, values);
}

function readSavedJson<T>(database: NthuseSqliteDatabase, table: string): T[] {
  try {
    return database.query(`SELECT definition_json FROM ${quoteIdentifier(table)} ORDER BY name`).map((row) => JSON.parse(String(row.definition_json)) as T);
  } catch {
    return [];
  }
}

export function persistProjectInSqlite(database: NthuseSqliteDatabase, project: DatabaseProject): void {
  ensureSystemTables(database);
  const stored = database.query(`SELECT payload, schema_signature FROM ${quoteIdentifier(WORKSPACE_TABLE)} WHERE key = 'main'`)[0];
  const previous = stored?.payload ? JSON.parse(String(stored.payload)) as ReturnType<typeof schemaPayload> : null;
  const changedSchema = !stored || String(stored.schema_signature) !== schemaSignature(project);

  database.run('PRAGMA foreign_keys = OFF');
  database.run('BEGIN IMMEDIATE');
  try {
    if (changedSchema) {
      for (const table of previous?.tables ?? []) database.run(`DROP TABLE IF EXISTS ${quoteIdentifier(table.name)}`);
      for (const table of project.tables) database.run(tableSql(project, table));
    } else {
      for (const table of project.tables) database.run(`DELETE FROM ${quoteIdentifier(table.name)}`);
    }

    for (const table of project.tables) {
      for (const row of table.records) insertRecord(database, table, row);
    }

    const payload = schemaPayload(project);
    database.run(`
      INSERT INTO ${quoteIdentifier(WORKSPACE_TABLE)} (key, name, payload, schema_signature)
      VALUES ('main', ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET name = excluded.name, payload = excluded.payload, schema_signature = excluded.schema_signature
    `, [project.name, JSON.stringify(payload), schemaSignature(project)]);

    for (const [table, items] of [[QUERY_TABLE, project.savedQueries ?? []], [FORM_TABLE, project.forms ?? []], [REPORT_TABLE, project.reports ?? []]] as const) {
      database.run(`DELETE FROM ${quoteIdentifier(table)}`);
      for (const item of items) {
        if (table === QUERY_TABLE) {
          const query = item as SavedQuery;
          database.run(`INSERT INTO ${quoteIdentifier(table)} (id, name, sql, definition_json) VALUES (?, ?, ?, ?)`, [query.id, query.name, query.sql, JSON.stringify(query.definition)]);
        } else {
          const definition = item as SavedForm | SavedReport;
          database.run(`INSERT INTO ${quoteIdentifier(table)} (id, name, definition_json) VALUES (?, ?, ?)`, [definition.id, definition.name, JSON.stringify(definition)]);
        }
      }
    }
    database.run('COMMIT');
  } catch (error) {
    try { database.run('ROLLBACK'); } catch { /* transaction already aborted */ }
    throw error;
  } finally {
    database.run('PRAGMA foreign_keys = ON');
  }

  const violations = database.query('PRAGMA foreign_key_check');
  if (violations.length) throw new Error('The database contains records that do not match their related keys.');
}

export function attachProjectMetadata(database: NthuseSqliteDatabase, project: DatabaseProject): void {
  ensureSystemTables(database);
  const payload = schemaPayload(project);
  database.run(`
    INSERT INTO ${quoteIdentifier(WORKSPACE_TABLE)} (key, name, payload, schema_signature)
    VALUES ('main', ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET name = excluded.name, payload = excluded.payload, schema_signature = excluded.schema_signature
  `, [project.name, JSON.stringify(payload), schemaSignature(project)]);
  for (const [table, items] of [[QUERY_TABLE, project.savedQueries ?? []], [FORM_TABLE, project.forms ?? []], [REPORT_TABLE, project.reports ?? []]] as const) {
    database.run(`DELETE FROM ${quoteIdentifier(table)}`);
    for (const item of items) {
      if (table === QUERY_TABLE) {
        const query = item as SavedQuery;
        database.run(`INSERT INTO ${quoteIdentifier(table)} (id, name, sql, definition_json) VALUES (?, ?, ?, ?)`, [query.id, query.name, query.sql, JSON.stringify(query.definition)]);
      } else {
        const definition = item as SavedForm | SavedReport;
        database.run(`INSERT INTO ${quoteIdentifier(table)} (id, name, definition_json) VALUES (?, ?, ?)`, [definition.id, definition.name, JSON.stringify(definition)]);
      }
    }
  }
}

function safeTableName(value: string): string {
  if (!value || value.startsWith('__nthuse_') || value.startsWith('sqlite_')) throw new Error('This SQLite file uses a reserved internal table name.');
  return value;
}

function inferFieldType(declaredType: string, isAutoNumber: boolean): DatabaseField['type'] {
  if (isAutoNumber) return 'auto-number';
  const type = declaredType.toUpperCase();
  if (type.includes('BOOL')) return 'yes-no';
  if (type.includes('INT')) return 'integer';
  if (type.includes('REAL') || type.includes('FLOA') || type.includes('DOUB') || type.includes('NUM') || type.includes('DEC')) return 'decimal';
  if (type.includes('DATE') || type.includes('TIME')) return 'date-time';
  return type.includes('CLOB') || type.includes('TEXT') ? 'long-text' : 'short-text';
}

function parseDefault(value: SqlValue): string | number | boolean | null | undefined {
  if (value == null) return undefined;
  const raw = String(value).trim();
  if (raw.toUpperCase() === 'NULL') return undefined;
  if (/^'(.*)'$/s.test(raw)) return raw.slice(1, -1).replaceAll("''", "'");
  if (/^(TRUE|FALSE)$/i.test(raw)) return raw.toUpperCase() === 'TRUE';
  const number = Number(raw);
  return Number.isFinite(number) ? number : raw;
}

function inspectTables(database: NthuseSqliteDatabase): { name: string; sql: string }[] {
  return database.query(`SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
    .map((row) => ({ name: String(row.name), sql: String(row.sql ?? '') }))
    .filter((table) => !SYSTEM_TABLES.has(table.name))
    .map((table) => ({ ...table, name: safeTableName(table.name) }));
}

function projectFromDatabase(database: NthuseSqliteDatabase, name: string, id: string): DatabaseProject {
  let storedSchema: Partial<DatabaseProject> | null = null;
  try {
    const rows = database.query(`SELECT payload FROM ${quoteIdentifier(WORKSPACE_TABLE)} WHERE key = 'main'`);
    if (rows[0]?.payload) storedSchema = JSON.parse(String(rows[0].payload)) as Partial<DatabaseProject>;
  } catch { /* Imported SQLite databases do not yet have Nthuse metadata. */ }

  let tables: DatabaseTable[];
  let relationships: DatabaseRelationship[];
  if (storedSchema && Array.isArray(storedSchema.tables) && Array.isArray(storedSchema.relationships)) {
    tables = storedSchema.tables.map((table) => ({ ...table, records: [] }));
    relationships = storedSchema.relationships;
  } else {
    const tableInfo = inspectTables(database);
    tables = tableInfo.map(({ name: tableName, sql }) => {
      const info = database.query(`PRAGMA table_info(${sqlLiteral(tableName)})`);
      const uniqueFieldIds = new Set<string>();
      for (const index of database.query(`PRAGMA index_list(${sqlLiteral(tableName)})`)) {
        if (Number(index.unique) !== 1) continue;
        for (const column of database.query(`PRAGMA index_info(${sqlLiteral(String(index.name))})`)) {
          uniqueFieldIds.add(String(column.name));
        }
      }
      const fields = info.map((column) => {
        const primaryKey = Number(column.pk) > 0;
        const autoNumber = primaryKey && String(column.type).toUpperCase() === 'INTEGER' && /AUTOINCREMENT/i.test(sql);
        const fieldName = String(column.name);
        return {
          id: `${tableName}.${fieldName}`,
          name: fieldName,
          type: inferFieldType(String(column.type ?? ''), autoNumber),
          primaryKey,
          required: Number(column.notnull) === 1,
          unique: uniqueFieldIds.has(fieldName),
          defaultValue: parseDefault(column.dflt_value),
        } satisfies DatabaseField;
      });
      return { id: `table:${tableName}`, name: tableName, fields, records: [] };
    });
    relationships = [];
    for (const table of tables) {
      for (const foreignKey of database.query(`PRAGMA foreign_key_list(${sqlLiteral(table.name)})`)) {
        const targetTable = tables.find((item) => item.name === String(foreignKey.table));
        const sourceField = table.fields.find((item) => item.name === String(foreignKey.from));
        const targetField = targetTable?.fields.find((item) => item.name === String(foreignKey.to));
        if (!targetTable || !sourceField || !targetField) continue;
        relationships.push({
          id: `relationship:${table.name}.${sourceField.name}:${targetTable.name}.${targetField.name}`,
          sourceTableId: table.id,
          sourceFieldId: sourceField.id,
          targetTableId: targetTable.id,
          targetFieldId: targetField.id,
          cardinality: sourceField.unique || sourceField.primaryKey ? 'one-to-one' : 'one-to-many',
        });
      }
    }
  }

  for (const table of tables) {
    const columns = table.fields.map((field) => quoteIdentifier(field.name));
    const hasRowid = !/WITHOUT\s+ROWID/i.test(inspectTables(database).find((item) => item.name === table.name)?.sql ?? '');
    let rows: SqlRow[];
    try {
      rows = database.query(`SELECT ${hasRowid ? 'rowid AS "__nthuse_rowid", ' : ''}${columns.join(', ')} FROM ${quoteIdentifier(table.name)}`);
    } catch {
      rows = database.query(`SELECT ${columns.join(', ')} FROM ${quoteIdentifier(table.name)}`);
    }
    table.records = rows.map((row, index) => {
      const key = table.fields.find((field) => field.primaryKey);
      const rowId = row.__nthuse_rowid;
      const recordId = rowId != null ? String(rowId) : key ? String(row[key.name] ?? index) : String(index + 1);
      const values = Object.fromEntries(table.fields.map((field) => {
        const value = row[field.name] ?? null;
        return [field.id, field.type === 'yes-no' && value != null ? Number(value) !== 0 : fieldValueFromSql(value)];
      }));
      return { id: recordId, values };
    });
  }

  return {
    id: storedSchema?.id ?? id,
    name: storedSchema?.name ?? name,
    updatedAt: storedSchema?.updatedAt ?? Date.now(),
    tables,
    relationships,
    savedQueries: storedSchema?.savedQueries ?? readSavedJson<SavedQuery>(database, QUERY_TABLE),
    forms: storedSchema?.forms ?? readSavedJson<SavedForm>(database, FORM_TABLE),
    reports: storedSchema?.reports ?? readSavedJson<SavedReport>(database, REPORT_TABLE),
  };
}

export async function openProjectDatabase(
  id: string,
  name: string,
  bytes?: Uint8Array,
): Promise<{ database: NthuseSqliteDatabase; project: DatabaseProject }> {
  const database = await NthuseSqliteDatabase.create(bytes);
  const project = projectFromDatabase(database, name, id);
  return { database, project };
}

export async function verifySqliteFile(bytes: Uint8Array): Promise<string> {
  const database = await NthuseSqliteDatabase.create(bytes);
  try {
    const integrity = database.query('PRAGMA integrity_check');
    if (integrity.length !== 1 || String(integrity[0].integrity_check).toLowerCase() !== 'ok') {
      throw new Error('This SQLite file did not pass its integrity check.');
    }
    return String(database.query('PRAGMA user_version')[0]?.user_version ?? 0);
  } finally {
    database.close();
  }
}

export async function getProjectFromBytes(bytes: Uint8Array, name: string, id: string): Promise<{ database: NthuseSqliteDatabase; project: DatabaseProject }> {
  const opened = await openProjectDatabase(id, name, bytes);
  const internalPresent = opened.database.query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`, [WORKSPACE_TABLE]).length > 0;
  if (!internalPresent) attachProjectMetadata(opened.database, { ...opened.project, id, name, updatedAt: Date.now() });
  return opened;
}

export async function readLegacyProjects(): Promise<DatabaseProject[]> {
  try {
    const data = JSON.parse(localStorage.getItem('nthuse-database-projects-v1') ?? '[]') as unknown;
    if (!Array.isArray(data)) return [];
    const valid = data.filter((item): item is DatabaseProject => Boolean(item && typeof item === 'object'
      && typeof (item as DatabaseProject).id === 'string'
      && typeof (item as DatabaseProject).name === 'string'
      && Array.isArray((item as DatabaseProject).tables)
      && Array.isArray((item as DatabaseProject).relationships)));
    return valid.map((item) => ({ ...item, savedQueries: item.savedQueries ?? [], forms: item.forms ?? [], reports: item.reports ?? [] }));
  } catch {
    return [];
  }
}

