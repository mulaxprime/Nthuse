export const FIELD_TYPES = [
  'short-text',
  'long-text',
  'integer',
  'decimal',
  'number',
  'date-time',
  'currency',
  'yes-no',
  'auto-number',
] as const;

export type FieldType = typeof FIELD_TYPES[number];
export type FieldValue = string | number | boolean | null;

export type DatabaseField = {
  id: string;
  name: string;
  type: FieldType;
  primaryKey?: boolean;
  required?: boolean;
  unique?: boolean;
  defaultValue?: string | number | boolean | null;
  minValue?: number;
  maxValue?: number;
};

export type DatabaseRecord = { id: string; values: Record<string, FieldValue> };
export type DatabaseTable = {
  id: string;
  name: string;
  fields: DatabaseField[];
  records: DatabaseRecord[];
};

export type DatabaseRelationship = {
  id: string;
  sourceTableId: string;
  sourceFieldId: string;
  targetTableId: string;
  targetFieldId: string;
  cardinality: 'one-to-one' | 'one-to-many';
};

export type DatabaseProject = {
  id: string;
  name: string;
  updatedAt: number;
  tables: DatabaseTable[];
  relationships: DatabaseRelationship[];
  savedQueries: SavedQuery[];
  forms: SavedForm[];
  reports: SavedReport[];
};

export type QueryOperator = 'equals' | 'not-equal' | 'contains' | 'greater-than' | 'less-than' | 'is-empty';
export type QueryCriterion = { fieldId: string; tableId?: string; operator: QueryOperator; value: string };
export type QueryFieldRef = { tableId: string; fieldId: string };
export type QueryDefinition = {
  tableId: string;
  fieldIds: string[];
  criteria: QueryCriterion[];
  join: 'and' | 'or';
  sortFieldId: string;
  sortDirection: 'ascending' | 'descending';
  joinRelationshipId?: string;
  joinRelationshipIds?: string[];
  selectedFields?: QueryFieldRef[];
  aggregate?: 'none' | 'count' | 'sum' | 'avg';
  aggregateFieldId?: string;
};

export type SavedQuery = { id: string; name: string; definition: QueryDefinition; sql: string };
export type FormControl = 'text' | 'textarea' | 'number' | 'date' | 'checkbox' | 'select';
export type SavedForm = {
  id: string;
  name: string;
  tableId: string;
  queryId?: string;
  heading?: string;
  submitLabel?: string;
  fields: Array<{ fieldId: string; label: string; control: FormControl; required: boolean; visible: boolean }>;
};
export type SavedReport = {
  id: string;
  name: string;
  title: string;
  tableId: string;
  queryId?: string;
  fieldIds: string[];
  groupFieldId: string;
  sortFieldId: string;
  totalFieldId?: string;
  groupColumn?: string;
  sortColumn?: string;
  totalColumn?: string;
  heading?: string;
};

const uid = (prefix: string) => `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
const field = (name: string, type: FieldType, opts: Partial<DatabaseField> = {}): DatabaseField => ({ id: uid('field'), name, type, ...opts });
const record = (values: Record<string, FieldValue>): DatabaseRecord => ({ id: uid('record'), values });

function table(name: string, fields: DatabaseField[], records: Record<string, FieldValue>[] = []): DatabaseTable {
  return { id: uid('table'), name, fields, records: records.map(record) };
}

export function createSampleProject(): DatabaseProject {
  const studentId = field('StudentID', 'auto-number', { primaryKey: true });
  const studentName = field('StudentName', 'short-text', { required: true });
  const studentClass = field('Class', 'short-text');
  const students = table('Students', [studentId, studentName, studentClass], [
    { [studentId.id]: 1, [studentName.id]: 'Keneilwe Moagi', [studentClass.id]: 'Form 4A' },
    { [studentId.id]: 2, [studentName.id]: 'Tebogo Dube', [studentClass.id]: 'Form 4B' },
    { [studentId.id]: 3, [studentName.id]: 'Amantle Ndlovu', [studentClass.id]: 'Form 5A' },
  ]);

  const courseId = field('CourseID', 'auto-number', { primaryKey: true });
  const courseName = field('CourseName', 'short-text', { required: true, unique: true });
  const tutor = field('Tutor', 'short-text');
  const courses = table('Courses', [courseId, courseName, tutor], [
    { [courseId.id]: 1, [courseName.id]: 'Computer Studies', [tutor.id]: 'Mr K. Molefe' },
    { [courseId.id]: 2, [courseName.id]: 'Mathematics', [tutor.id]: 'Ms O. Dube' },
  ]);

  const enrolmentId = field('EnrolmentID', 'auto-number', { primaryKey: true });
  const enrolledStudent = field('StudentID', 'number', { required: true });
  const enrolledCourse = field('CourseID', 'number', { required: true });
  const enrolledOn = field('EnrolledOn', 'date-time');
  const enrolments = table('Enrolments', [enrolmentId, enrolledStudent, enrolledCourse, enrolledOn], [
    { [enrolmentId.id]: 1, [enrolledStudent.id]: 1, [enrolledCourse.id]: 1, [enrolledOn.id]: '2026-01-15T09:00' },
    { [enrolmentId.id]: 2, [enrolledStudent.id]: 2, [enrolledCourse.id]: 1, [enrolledOn.id]: '2026-01-16T09:30' },
    { [enrolmentId.id]: 3, [enrolledStudent.id]: 1, [enrolledCourse.id]: 2, [enrolledOn.id]: '2026-01-17T10:00' },
  ]);

  const relationship = (sourceField: DatabaseField, targetTable: DatabaseTable, targetField: DatabaseField): DatabaseRelationship => ({
    id: uid('relationship'),
    sourceTableId: enrolments.id,
    sourceFieldId: sourceField.id,
    targetTableId: targetTable.id,
    targetFieldId: targetField.id,
    cardinality: 'one-to-many',
  });

  const studentRelationship = relationship(enrolledStudent, students, studentId);
  const courseRelationship = relationship(enrolledCourse, courses, courseId);

  return {
    id: uid('database'),
    name: 'BGCSE Practice Library',
    updatedAt: Date.now(),
    tables: [students, courses, enrolments],
    relationships: [
      studentRelationship,
      courseRelationship,
    ],
    savedQueries: [{
      id: uid('query'),
      name: 'Enrolments with student and course',
      definition: {
        tableId: enrolments.id,
        fieldIds: [enrolmentId.id],
        selectedFields: [
          { tableId: students.id, fieldId: studentName.id },
          { tableId: courses.id, fieldId: courseName.id },
          { tableId: enrolments.id, fieldId: enrolledOn.id },
        ],
        criteria: [],
        join: 'and',
        sortFieldId: enrolledOn.id,
        sortDirection: 'ascending',
        joinRelationshipIds: [studentRelationship.id, courseRelationship.id],
        aggregate: 'none',
      },
      sql: `SELECT "t1"."StudentName" AS "Students.StudentName", "t2"."CourseName" AS "Courses.CourseName", "t0"."EnrolledOn" AS "Enrolments.EnrolledOn" FROM "Enrolments" AS "t0" JOIN "Students" AS "t1" ON "t0"."StudentID" = "t1"."StudentID" JOIN "Courses" AS "t2" ON "t0"."CourseID" = "t2"."CourseID" ORDER BY "t0"."EnrolledOn" ASC`,
    }],
    forms: [
      { id: uid('form'), name: 'Student entry', tableId: students.id, fields: students.fields.map((item) => ({ fieldId: item.id, label: item.name, control: item.type === 'long-text' ? 'textarea' as const : item.type === 'yes-no' ? 'checkbox' as const : 'text' as const, required: Boolean(item.required), visible: true })) },
    ],
    reports: [
      { id: uid('report'), name: 'Course enrolment list', title: 'Course Enrolments', tableId: enrolments.id, queryId: undefined, fieldIds: [enrolmentId.id, enrolledStudent.id, enrolledCourse.id, enrolledOn.id], groupFieldId: enrolledCourse.id, sortFieldId: enrolledOn.id },
    ],
  };
}

export function createTable(project: DatabaseProject, name = 'New table'): DatabaseProject {
  const safeName = name.trim() || 'New table';
  if (safeName.startsWith('__nthuse_')) throw new Error('Table names starting with __nthuse_ are reserved for Nthuse Database.');
  if (project.tables.some((item) => item.name.toLocaleLowerCase() === safeName.toLocaleLowerCase())) {
    throw new Error('A table with that name already exists.');
  }
  const id = field('ID', 'auto-number', { primaryKey: true });
  return { ...project, tables: [...project.tables, table(safeName, [id])] };
}

export function renameTable(project: DatabaseProject, tableId: string, name: string): DatabaseProject {
  const safeName = name.trim();
  if (!safeName) throw new Error('Enter a table name.');
  if (safeName.startsWith('__nthuse_')) throw new Error('Table names starting with __nthuse_ are reserved for Nthuse Database.');
  if (project.tables.some((item) => item.id !== tableId && item.name.toLocaleLowerCase() === safeName.toLocaleLowerCase())) {
    throw new Error('A table with that name already exists.');
  }
  return { ...project, tables: project.tables.map((item) => item.id === tableId ? { ...item, name: safeName } : item) };
}

export function deleteTable(project: DatabaseProject, tableId: string): DatabaseProject {
  return {
    ...project,
    tables: project.tables.filter((item) => item.id !== tableId),
    relationships: project.relationships.filter((item) => item.sourceTableId !== tableId && item.targetTableId !== tableId),
  };
}

export function addField(project: DatabaseProject, tableId: string, input: Omit<DatabaseField, 'id'>): DatabaseProject {
  const target = project.tables.find((item) => item.id === tableId);
  if (!target) throw new Error('Choose an existing table.');
  const name = input.name.trim();
  if (!name) throw new Error('Enter a field name.');
  if (target.fields.some((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    throw new Error('A field with that name already exists.');
  }
  if (input.primaryKey && target.records.length) throw new Error('A primary key must be set on an empty table. Choose a unique field or clear the records first.');
  if (input.required && target.records.length && input.defaultValue == null) throw new Error('Set a default value before adding a required field to a table that already has records.');
  const newField: DatabaseField = { ...input, id: uid('field'), name };
  return {
    ...project,
    tables: project.tables.map((item) => item.id === tableId ? {
      ...item,
      fields: [...item.fields, newField],
      records: item.records.map((row) => ({ ...row, values: { ...row.values, [newField.id]: input.defaultValue ?? (input.type === 'yes-no' ? false : null) } })),
    } : item),
  };
}

export function removeField(project: DatabaseProject, tableId: string, fieldId: string): DatabaseProject {
  if (project.relationships.some((item) => (item.sourceTableId === tableId && item.sourceFieldId === fieldId) || (item.targetTableId === tableId && item.targetFieldId === fieldId))) {
    throw new Error('Remove the field’s relationship before deleting it.');
  }
  const target = project.tables.find((item) => item.id === tableId);
  if (!target) return project;
  if (target.fields.find((item) => item.id === fieldId)?.primaryKey && target.records.length) {
    throw new Error('Clear the table records before removing its primary key.');
  }
  return {
    ...project,
    tables: project.tables.map((item) => item.id === tableId ? {
      ...item,
      fields: item.fields.filter((fieldItem) => fieldItem.id !== fieldId),
      records: item.records.map((row) => {
        const values = { ...row.values };
        delete values[fieldId];
        return { ...row, values };
      }),
    } : item),
  };
}

export function setPrimaryKey(project: DatabaseProject, tableId: string, fieldId: string): DatabaseProject {
  const target = project.tables.find((item) => item.id === tableId);
  const key = target?.fields.find((item) => item.id === fieldId);
  if (!target || !key) throw new Error('Choose a field in this table.');
  const seen = new Set<string>();
  for (const row of target.records) {
    const value = row.values[fieldId];
    if (value == null || value === '') throw new Error('Every record needs a value before this can be the primary key.');
    const hash = `${typeof value}:${String(value)}`;
    if (seen.has(hash)) throw new Error('Primary-key values must be unique.');
    seen.add(hash);
  }
  return {
    ...project,
    tables: project.tables.map((item) => item.id === tableId ? {
      ...item,
      fields: item.fields.map((fieldItem) => ({ ...fieldItem, primaryKey: fieldItem.id === fieldId, unique: fieldItem.id === fieldId || fieldItem.unique })),
    } : item),
  };
}

export function renameField(project: DatabaseProject, tableId: string, fieldId: string, name: string): DatabaseProject {
  const target = project.tables.find((item) => item.id === tableId);
  const fieldItem = target?.fields.find((item) => item.id === fieldId);
  const safeName = name.trim();
  if (!target || !fieldItem) throw new Error('Choose an existing field.');
  if (!safeName) throw new Error('Enter a field name.');
  if (target.fields.some((item) => item.id !== fieldId && item.name.toLocaleLowerCase() === safeName.toLocaleLowerCase())) {
    throw new Error('A field with that name already exists.');
  }
  return { ...project, tables: project.tables.map((item) => item.id === tableId ? {
    ...item,
    fields: item.fields.map((candidate) => candidate.id === fieldId ? { ...candidate, name: safeName } : candidate),
  } : item) };
}

function validateFieldValue(fieldItem: DatabaseField, value: FieldValue): string | null {
  if ((fieldItem.required || fieldItem.primaryKey) && (value == null || value === '')) return `${fieldItem.name} is required.`;
  if (value == null || value === '') return null;
  if ((fieldItem.type === 'integer' || fieldItem.type === 'decimal' || fieldItem.type === 'number' || fieldItem.type === 'currency' || fieldItem.type === 'auto-number') && (typeof value !== 'number' || !Number.isFinite(value))) {
    return `${fieldItem.name} must be a number.`;
  }
  if (fieldItem.type === 'integer' && typeof value === 'number' && !Number.isInteger(value)) return `${fieldItem.name} must be a whole number.`;
  if (typeof value === 'number' && fieldItem.minValue != null && value < fieldItem.minValue) return `${fieldItem.name} must be at least ${fieldItem.minValue}.`;
  if (typeof value === 'number' && fieldItem.maxValue != null && value > fieldItem.maxValue) return `${fieldItem.name} must be at most ${fieldItem.maxValue}.`;
  if (fieldItem.type === 'yes-no' && typeof value !== 'boolean') return `${fieldItem.name} must be Yes or No.`;
  if ((fieldItem.type === 'short-text' || fieldItem.type === 'long-text' || fieldItem.type === 'date-time') && typeof value !== 'string') {
    return `${fieldItem.name} must be text.`;
  }
  if (fieldItem.type === 'date-time' && typeof value === 'string' && Number.isNaN(Date.parse(value))) {
    return `${fieldItem.name} must be a valid date and time.`;
  }
  return null;
}

function normalizedRecord(tableItem: DatabaseTable, values: Record<string, FieldValue>, existing?: DatabaseRecord): Record<string, FieldValue> {
  const next = { ...existing?.values, ...values };
  for (const fieldItem of tableItem.fields) {
    if ((next[fieldItem.id] == null || next[fieldItem.id] === '') && fieldItem.defaultValue != null) next[fieldItem.id] = fieldItem.defaultValue;
    if (fieldItem.type === 'auto-number' && (next[fieldItem.id] == null || next[fieldItem.id] === '')) {
      const max = Math.max(0, ...tableItem.records.map((item) => Number(item.values[fieldItem.id]) || 0));
      next[fieldItem.id] = max + 1;
    }
    const problem = validateFieldValue(fieldItem, next[fieldItem.id] ?? null);
    if (problem) throw new Error(problem);
    const value = next[fieldItem.id];
    if (fieldItem.unique || fieldItem.primaryKey) {
      if (value != null && tableItem.records.some((item) => item.id !== existing?.id && item.values[fieldItem.id] === value)) {
        throw new Error(`${fieldItem.name} must be unique.`);
      }
    }
  }
  return next;
}

function validateRelationships(project: DatabaseProject, tableId: string, values: Record<string, FieldValue>, existing?: DatabaseRecord): void {
  for (const relation of project.relationships.filter((item) => item.sourceTableId === tableId)) {
    const source = project.tables.find((item) => item.id === relation.sourceTableId)!;
    const target = project.tables.find((item) => item.id === relation.targetTableId)!;
    const value = values[relation.sourceFieldId];
    if (value == null || value === '') continue;
    const targetExists = target.records.some((row) => row.values[relation.targetFieldId] === value);
    if (!targetExists) throw new Error(`Choose an existing ${target.name} record for this relationship.`);
    if (relation.cardinality === 'one-to-one' && source.records.some((row) => row.id !== existing?.id && row.values[relation.sourceFieldId] === value)) {
      throw new Error('This relationship allows each related record to be used once.');
    }
  }
}

export function addRecord(project: DatabaseProject, tableId: string, values: Record<string, FieldValue>): DatabaseProject {
  const target = project.tables.find((item) => item.id === tableId);
  if (!target) throw new Error('Choose an existing table.');
  const nextValues = normalizedRecord(target, values);
  validateRelationships(project, tableId, nextValues);
  return { ...project, tables: project.tables.map((item) => item.id === tableId ? { ...item, records: [...item.records, { id: uid('record'), values: nextValues }] } : item) };
}

export function updateRecord(project: DatabaseProject, tableId: string, recordId: string, values: Record<string, FieldValue>): DatabaseProject {
  const target = project.tables.find((item) => item.id === tableId);
  const existing = target?.records.find((item) => item.id === recordId);
  if (!target || !existing) throw new Error('Choose an existing record.');
  const nextValues = normalizedRecord(target, values, existing);
  validateRelationships(project, tableId, nextValues, existing);
  return { ...project, tables: project.tables.map((item) => item.id === tableId ? {
    ...item,
    records: item.records.map((row) => row.id === recordId ? { ...row, values: nextValues } : row),
  } : item) };
}

export function deleteRecord(project: DatabaseProject, tableId: string, recordId: string): DatabaseProject {
  const target = project.tables.find((item) => item.id === tableId);
  const deleted = target?.records.find((item) => item.id === recordId);
  if (!target || !deleted) return project;
  for (const relation of project.relationships.filter((item) => item.targetTableId === tableId)) {
    const targetValue = deleted.values[relation.targetFieldId];
    const source = project.tables.find((item) => item.id === relation.sourceTableId);
    if (source?.records.some((row) => row.values[relation.sourceFieldId] === targetValue)) {
      throw new Error(`This record is used by ${source.name}. Remove those related records first.`);
    }
  }
  return { ...project, tables: project.tables.map((item) => item.id === tableId ? { ...item, records: item.records.filter((row) => row.id !== recordId) } : item) };
}

export function createRelationship(project: DatabaseProject, relation: Omit<DatabaseRelationship, 'id'>): DatabaseProject {
  if (relation.sourceTableId === relation.targetTableId) throw new Error('Choose two different tables for this relationship.');
  const source = project.tables.find((item) => item.id === relation.sourceTableId);
  const target = project.tables.find((item) => item.id === relation.targetTableId);
  const sourceField = source?.fields.find((item) => item.id === relation.sourceFieldId);
  const targetField = target?.fields.find((item) => item.id === relation.targetFieldId);
  if (!source || !target || !sourceField || !targetField) throw new Error('Choose valid fields from both tables.');
  if (!targetField.primaryKey && !targetField.unique) throw new Error('The related field must be a primary key or unique.');
  const numberTypes: FieldType[] = ['number', 'auto-number'];
  if (sourceField.type !== targetField.type && !(numberTypes.includes(sourceField.type) && numberTypes.includes(targetField.type))) {
    throw new Error('The related fields must use compatible data types.');
  }
  if (project.relationships.some((item) => item.sourceFieldId === sourceField.id && item.targetTableId === target.id && item.targetFieldId === targetField.id)) {
    throw new Error('That relationship already exists.');
  }
  const values = new Set(target.records.map((row) => row.values[targetField.id]));
  if (source.records.some((row) => row.values[sourceField.id] != null && row.values[sourceField.id] !== '' && !values.has(row.values[sourceField.id]))) {
    throw new Error('Existing values do not match records in the related table.');
  }
  if (relation.cardinality === 'one-to-one') {
    const sourceValues = source.records.map((row) => row.values[sourceField.id]).filter((value) => value != null && value !== '');
    if (new Set(sourceValues).size !== sourceValues.length) throw new Error('Existing values must be unique for a one-to-one relationship.');
  }
  return { ...project, relationships: [...project.relationships, { ...relation, id: uid('relationship') }] };
}

function matches(value: FieldValue, criterion: QueryCriterion): boolean {
  const expected = criterion.value;
  switch (criterion.operator) {
    case 'is-empty': return value == null || value === '';
    case 'equals': return String(value ?? '').toLocaleLowerCase() === expected.toLocaleLowerCase();
    case 'not-equal': return String(value ?? '').toLocaleLowerCase() !== expected.toLocaleLowerCase();
    case 'contains': return String(value ?? '').toLocaleLowerCase().includes(expected.toLocaleLowerCase());
    case 'greater-than': return Number(value) > Number(expected);
    case 'less-than': return Number(value) < Number(expected);
  }
}

export function runQuery(project: DatabaseProject, query: QueryDefinition): DatabaseRecord[] {
  const target = project.tables.find((item) => item.id === query.tableId);
  if (!target) return [];
  const criteria = query.criteria.filter((item) => item.fieldId);
  const selected = target.records.filter((row) => criteria.length === 0 || (query.join === 'and'
    ? criteria.every((item) => matches(row.values[item.fieldId], item))
    : criteria.some((item) => matches(row.values[item.fieldId], item))));
  if (query.sortFieldId) {
    const direction = query.sortDirection === 'ascending' ? 1 : -1;
    selected.sort((left, right) => {
      const a = left.values[query.sortFieldId];
      const b = right.values[query.sortFieldId];
      if (a == null) return -direction;
      if (b == null) return direction;
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction;
      return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }) * direction;
    });
  }
  return selected.map((row) => ({ ...row, values: Object.fromEntries(query.fieldIds.map((id) => [id, row.values[id] ?? null])) }));
}

export function validateFieldInput(fieldItem: DatabaseField, rawValue: string | boolean): FieldValue {
  if (fieldItem.type === 'auto-number') return null;
  if (fieldItem.type === 'yes-no') return Boolean(rawValue);
  if (rawValue === '') return null;
  if (fieldItem.type === 'integer' || fieldItem.type === 'decimal' || fieldItem.type === 'number' || fieldItem.type === 'currency') {
    const value = Number(rawValue);
    if (!Number.isFinite(value)) throw new Error(`${fieldItem.name} must be a number.`);
    if (fieldItem.type === 'integer' && !Number.isInteger(value)) throw new Error(`${fieldItem.name} must be a whole number.`);
    if (fieldItem.minValue != null && value < fieldItem.minValue) throw new Error(`${fieldItem.name} must be at least ${fieldItem.minValue}.`);
    if (fieldItem.maxValue != null && value > fieldItem.maxValue) throw new Error(`${fieldItem.name} must be at most ${fieldItem.maxValue}.`);
    return value;
  }
  return String(rawValue);
}

