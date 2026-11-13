import type { DatabaseProject, DatabaseTable, FieldValue, QueryDefinition, QueryFieldRef } from './model';

function quote(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

export type QueryPlan = { sql: string; values: Array<string | number | null>; columns: string[] };

function fieldFor(project: DatabaseProject, tableId: string, fieldId: string) {
  const table = project.tables.find((item) => item.id === tableId);
  const field = table?.fields.find((item) => item.id === fieldId);
  if (!table || !field) throw new Error('Choose a field from one of the selected tables.');
  return { table, field };
}

export function buildQueryPlan(project: DatabaseProject, definition: QueryDefinition): QueryPlan {
  const base = project.tables.find((item) => item.id === definition.tableId);
  if (!base) throw new Error('Choose a table for this query.');

  const selectedRelations = definition.joinRelationshipIds?.length
    ? definition.joinRelationshipIds
    : definition.joinRelationshipId ? [definition.joinRelationshipId] : [];
  const relationSet = new Set(selectedRelations);
  const aliases = new Map<string, string>([[base.id, 't0']]);
  const joins: string[] = [];
  const pending = project.relationships.filter((item) => relationSet.has(item.id));

  while (pending.length) {
    const index = pending.findIndex((relation) => aliases.has(relation.sourceTableId) !== aliases.has(relation.targetTableId));
    if (index < 0) throw new Error('Add connected relationships to join each selected table to the starting table.');
    const [relation] = pending.splice(index, 1);
    const source = project.tables.find((item) => item.id === relation.sourceTableId);
    const target = project.tables.find((item) => item.id === relation.targetTableId);
    const sourceField = source?.fields.find((item) => item.id === relation.sourceFieldId);
    const targetField = target?.fields.find((item) => item.id === relation.targetFieldId);
    if (!source || !target || !sourceField || !targetField) throw new Error('A selected relationship is incomplete.');

    const nextTable = aliases.has(source.id) ? target : source;
    if (aliases.has(nextTable.id)) continue;
    const alias = `t${aliases.size}`;
    aliases.set(nextTable.id, alias);
    const sourceAlias = aliases.get(source.id)!;
    const targetAlias = aliases.get(target.id)!;
    joins.push(`JOIN ${quote(nextTable.name)} AS ${quote(alias)} ON ${quote(sourceAlias)}.${quote(sourceField.name)} = ${quote(targetAlias)}.${quote(targetField.name)}`);
  }

  const chosenFields: QueryFieldRef[] = definition.selectedFields?.length
    ? definition.selectedFields
    : (definition.fieldIds.length ? definition.fieldIds : base.fields.map((item) => item.id)).map((fieldId) => ({ tableId: base.id, fieldId }));
  for (const field of chosenFields) {
    if (!aliases.has(field.tableId)) throw new Error('A selected field belongs to a table that is not joined.');
  }

  let select: string[];
  if (definition.aggregate && definition.aggregate !== 'none') {
    if (definition.aggregate === 'count') {
      select = ['COUNT(*) AS "Count"'];
    } else {
      if (!definition.aggregateFieldId) throw new Error('Choose a numeric field for this aggregate.');
      const found = fieldFor(project, base.id, definition.aggregateFieldId);
      if (!['integer', 'decimal', 'number', 'currency', 'auto-number'].includes(found.field.type)) {
        throw new Error('SUM and AVG need a numeric field.');
      }
      const alias = aliases.get(base.id)!;
      const fn = definition.aggregate.toUpperCase();
      select = [`${fn}(${quote(alias)}.${quote(found.field.name)}) AS ${quote(fn)}`];
    }
  } else {
    if (!chosenFields.length) throw new Error('Select at least one field to show.');
    select = chosenFields.map(({ tableId, fieldId }) => {
      const { table, field } = fieldFor(project, tableId, fieldId);
      return `${quote(aliases.get(tableId)!)}.${quote(field.name)} AS ${quote(`${table.name}.${field.name}`)}`;
    });
  }

  const values: Array<string | number | null> = [];
  const conditions: string[] = [];
  for (const criterion of definition.criteria) {
    if (!criterion.fieldId) continue;
    const tableId = criterion.tableId ?? base.id;
    if (!aliases.has(tableId)) throw new Error('A filter field belongs to a table that is not joined.');
    const { field } = fieldFor(project, tableId, criterion.fieldId);
    const column = `${quote(aliases.get(tableId)!)}.${quote(field.name)}`;
    if (criterion.operator === 'is-empty') {
      conditions.push(`(${column} IS NULL OR ${column} = '')`);
      continue;
    }
    if (!criterion.value.trim()) continue;
    switch (criterion.operator) {
      case 'equals': conditions.push(`${column} = ?`); values.push(criterion.value); break;
      case 'not-equal': conditions.push(`${column} <> ?`); values.push(criterion.value); break;
      case 'contains': conditions.push(`${column} LIKE ?`); values.push(`%${criterion.value}%`); break;
      case 'greater-than': conditions.push(`${column} > ?`); values.push(Number(criterion.value)); break;
      case 'less-than': conditions.push(`${column} < ?`); values.push(Number(criterion.value)); break;
    }
  }

  let sql = `SELECT ${select.join(', ')} FROM ${quote(base.name)} AS "t0" ${joins.join(' ')}`.trim();
  if (conditions.length) sql += ` WHERE ${conditions.join(definition.join === 'or' ? ' OR ' : ' AND ')}`;
  if ((!definition.aggregate || definition.aggregate === 'none') && definition.sortFieldId) {
    const sort = fieldFor(project, base.id, definition.sortFieldId);
    sql += ` ORDER BY ${quote(aliases.get(base.id)!)}.${quote(sort.field.name)} ${definition.sortDirection === 'descending' ? 'DESC' : 'ASC'}`;
  }
  return { sql, values, columns: select.map((item) => item.match(/\sAS\s+"([^"]+)"$/i)?.[1] ?? item) };
}

export function isReadOnlySql(sql: string): boolean {
  let clean = '';
  let quoteChar = '';
  let semicolons = 0;
  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index];
    const next = sql[index + 1];
    if (quoteChar) {
      if (char === quoteChar && next === quoteChar) { index += 1; continue; }
      if (char === quoteChar) quoteChar = '';
      continue;
    }
    if (char === '-' && next === '-') {
      while (index < sql.length && sql[index] !== '\n') index += 1;
      clean += ' ';
      continue;
    }
    if (char === '/' && next === '*') {
      const end = sql.indexOf('*/', index + 2);
      if (end < 0) return false;
      index = end + 1;
      clean += ' ';
      continue;
    }
    if (char === "'" || char === '"' || char === '`' || char === '[') {
      quoteChar = char === '[' ? ']' : char;
      clean += ' ';
      continue;
    }
    if (char === ';') semicolons += 1;
    clean += char;
  }
  if (quoteChar || semicolons > 1) return false;
  const words = clean.toUpperCase().match(/[A-Z_][A-Z0-9_]*/g) ?? [];
  if (!['SELECT', 'WITH', 'EXPLAIN'].includes(words[0] ?? '')) return false;
  const blocked = new Set(['INSERT', 'UPDATE', 'DELETE', 'REPLACE', 'DROP', 'CREATE', 'ALTER', 'ATTACH', 'DETACH', 'PRAGMA', 'VACUUM', 'REINDEX', 'ANALYZE']);
  return !words.some((word) => blocked.has(word));
}

export type QueryRows = { columns: string[]; rows: FieldValue[][] };

type SqlResult = { columns: string[]; values: Array<Array<string | number | Uint8Array | null>> };

export function unpackSqlResult(result: SqlResult | undefined): QueryRows {
  return result ? { columns: result.columns, rows: result.values.map((row) => row.map((value) => value instanceof Uint8Array ? `[Binary data: ${value.byteLength} bytes]` : value)) } : { columns: [], rows: [] };
}

export function describeTable(table: DatabaseTable): string {
  return table.fields.map((field) => `${field.name} (${field.type})`).join(', ');
}
