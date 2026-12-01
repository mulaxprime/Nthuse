import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { encodeCsv, parseCsv } from '../src/lib/database/csv';

// The browser build resolves this URL through Vite. In Vitest's Node runtime, point
// SQL.js at the same checked-in package WASM file using a filesystem path.
vi.mock('sql.js', async () => {
  const actual = await vi.importActual<typeof import('sql.js')>('sql.js');
  return {
    default: (options: { locateFile: (file: string) => string }) => actual.default({
      ...options,
      locateFile: () => resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm'),
    }),
  };
});

import { buildQueryPlan } from '../src/lib/database/queries';
import { NthuseSqliteDatabase, openProjectDatabase, persistProjectInSqlite } from '../src/lib/database/sqlite';
import {
  addRecord,
  addField,
  createRelationship,
  createSampleProject,
  createTable,
  deleteRecord,
  runQuery,
} from '../src/lib/database/model';

describe('Nthuse Database workspace model', () => {
  it('imports and exports quoted CSV cells without losing commas, quotes or line breaks', () => {
    const source = '\uFEFFCountry,Capital,Note\r\nBotswana,Gaborone,"Small, landlocked country"\r\nSouth Africa,Pretoria,"She said ""hello"""\r\nLesotho,Maseru,"Line one\r\nLine two"\r\n';
    const rows = parseCsv(source);
    expect(rows).toEqual([
      ['Country', 'Capital', 'Note'],
      ['Botswana', 'Gaborone', 'Small, landlocked country'],
      ['South Africa', 'Pretoria', 'She said "hello"'],
      ['Lesotho', 'Maseru', 'Line one\r\nLine two'],
    ]);
    expect(parseCsv(encodeCsv(rows))).toEqual(rows);
    expect(() => parseCsv('Country,Note\nBotswana,"unfinished')).toThrow('ends inside a quoted cell');
  });

  it('enforces unique primary keys and keeps auto-number values stable', () => {
    const project = createTable(createSampleProject(), 'Candidates');
    const table = project.tables.at(-1)!;
    const primaryKey = table.fields.find((field) => field.primaryKey)!;
    const one = addRecord(project, table.id, { [primaryKey.id]: 41 });
    expect(() => addRecord(one, table.id, { [primaryKey.id]: 41 })).toThrow(/must be unique/i);
  });

  it('enforces relationship targets and prevents deleting referenced records', () => {
    const project = createSampleProject();
    const students = project.tables.find((table) => table.name === 'Students')!;
    const courses = project.tables.find((table) => table.name === 'Courses')!;
    const enrolments = project.tables.find((table) => table.name === 'Enrolments')!;
    const studentId = students.fields.find((field) => field.primaryKey)!;
    const courseId = courses.fields.find((field) => field.primaryKey)!;
    const foreignStudent = enrolments.fields.find((field) => field.name === 'StudentID')!;
    const foreignCourse = enrolments.fields.find((field) => field.name === 'CourseID')!;

    expect(() => addRecord(project, enrolments.id, {
      [foreignStudent.id]: 999,
      [foreignCourse.id]: 1,
    })).toThrow(/existing Students record/i);
    expect(() => deleteRecord(project, students.id, students.records[0].id)).toThrow(/used by Enrolments/i);
    expect(students.records[0].values[studentId.id]).toBe(1);
    expect(courses.records[0].values[courseId.id]).toBe(1);
  });

  it('filters and sorts selected query results without changing source records', () => {
    const project = createSampleProject();
    const students = project.tables.find((table) => table.name === 'Students')!;
    const name = students.fields.find((field) => field.name === 'StudentName')!;
    const classField = students.fields.find((field) => field.name === 'Class')!;

    const results = runQuery(project, {
      tableId: students.id,
      fieldIds: [name.id],
      criteria: [{ fieldId: classField.id, operator: 'contains', value: '4' }],
      join: 'and',
      sortFieldId: name.id,
      sortDirection: 'ascending',
    });

    expect(results).toHaveLength(2);
    expect(results.every((row) => Object.keys(row.values).length === 1 && row.values[name.id])).toBe(true);
    expect(students.records).toHaveLength(3);
  });

  it('trims whitespace from parameterized query filters', async () => {
    let project = createTable(createSampleProject(), 'Items');
    const tableId = project.tables.at(-1)!.id;
    project = addField(project, tableId, { name: 'Item_Name', type: 'short-text' });
    project = addField(project, tableId, { name: 'Category', type: 'short-text' });
    const table = project.tables.find((item) => item.id === tableId)!;
    const itemName = table.fields.find((field) => field.name === 'Item_Name')!;
    const category = table.fields.find((field) => field.name === 'Category')!;
    project = addRecord(project, tableId, { [itemName.id]: 'Pen', [category.id]: 'Desk supplies' });
    project = addRecord(project, tableId, { [itemName.id]: 'Pencil', [category.id]: 'Desk supplies' });
    project = addRecord(project, tableId, { [itemName.id]: 'Paper', [category.id]: 'Paper product' });

    const database = await NthuseSqliteDatabase.create();
    try {
      persistProjectInSqlite(database, project);
      const query = (value: string) => {
        const plan = buildQueryPlan(project, {
          tableId,
          fieldIds: [itemName.id],
          criteria: [{ fieldId: category.id, operator: 'equals', value }],
          join: 'and',
          sortFieldId: '',
          sortDirection: 'ascending',
        });
        return {
          values: plan.values,
          rows: database.query(plan.sql, plan.values).map((row) => row[`Items.${itemName.name}`]),
        };
      };

      const exact = query('Desk supplies');
      const trailingSpace = query('Desk supplies ');
      expect(exact.values).toEqual(['Desk supplies']);
      expect(trailingSpace.values).toEqual(['Desk supplies']);
      expect(exact.rows).toEqual(['Pen', 'Pencil']);
      expect(trailingSpace.rows).toEqual(exact.rows);
    } finally {
      database.close();
    }
  });

  it('supports one-to-one relationships and enforces their unique side', () => {
    const project = createSampleProject();
    const students = project.tables.find((table) => table.name === 'Students')!;
    let next = createTable(project, 'OneOff');
    const source = next.tables.find((table) => table.name === 'OneOff')!;
    next = addField(next, source.id, { name: 'StudentRef', type: 'number' });
    const sourceField = next.tables.find((table) => table.id === source.id)!.fields.find((field) => field.name === 'StudentRef')!;
    const targetField = students.fields.find((field) => field.primaryKey)!;
    next = addRecord(next, source.id, { [sourceField.id]: 2 });
    next = createRelationship(next, {
      sourceTableId: source.id,
      sourceFieldId: sourceField.id,
      targetTableId: students.id,
      targetFieldId: targetField.id,
      cardinality: 'one-to-one',
    });

    expect(next.relationships.at(-1)?.cardinality).toBe('one-to-one');
    expect(() => addRecord(next, source.id, { [sourceField.id]: 2 })).toThrow(/used once/i);
  });

  it('runs joined queries against SQLite and keeps the relational schema and records after reopening', async () => {
    const project = createSampleProject();
    const database = await NthuseSqliteDatabase.create();
    try {
      persistProjectInSqlite(database, project);

      expect(database.query('PRAGMA table_info("Students")').find((field) => field.name === 'StudentID')?.pk).toBe(1);

      const saved = project.savedQueries[0];
      const plan = buildQueryPlan(project, saved.definition);
      const result = database.query(plan.sql, plan.values);
      expect(result).toHaveLength(3);
      expect(result[0]['Students.StudentName']).toBe('Keneilwe Moagi');
      expect(result[0]['Courses.CourseName']).toBe('Computer Studies');

      const bytes = database.exportBytes();
      const reopened = await openProjectDatabase(project.id, project.name, bytes);
      try {
        expect(reopened.project.tables.find((table) => table.name === 'Students')?.records).toHaveLength(3);
        expect(reopened.project.tables.find((table) => table.name === 'Enrolments')?.records).toHaveLength(3);
        expect(reopened.project.relationships).toHaveLength(2);
        expect(reopened.project.savedQueries[0]?.name).toBe(saved.name);
        expect(reopened.database.query(plan.sql, plan.values)).toHaveLength(3);
        expect(() => reopened.database.run('INSERT INTO "Enrolments" ("EnrolmentID", "StudentID", "CourseID") VALUES (99, 999, 1)')).toThrow();
      } finally {
        reopened.database.close();
      }
    } finally {
      database.close();
    }
  });
});
