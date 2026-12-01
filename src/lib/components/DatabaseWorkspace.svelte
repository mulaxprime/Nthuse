<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { encodeCsv, parseCsv } from '../database/csv';
  import {
    FIELD_TYPES,
    addField,
    addRecord,
    createRelationship,
    createSampleProject,
    createTable,
    deleteRecord,
    deleteTable,
    removeField,
    renameField,
    renameTable,
    runQuery,
    setPrimaryKey,
    updateRecord,
    validateFieldInput,
    type DatabaseField,
    type DatabaseProject,
    type DatabaseRecord,
    type DatabaseTable,
    type FieldType,
    type FieldValue,
    type FormControl,
    type QueryCriterion,
    type QueryDefinition,
    type SavedForm,
    type SavedQuery,
    type SavedReport,
  } from '../database/model';
  import {
    attachProjectMetadata,
    getProjectFromBytes,
    getStoredDatabase,
    listDatabases,
    NthuseSqliteDatabase,
    openProjectDatabase,
    persistProjectInSqlite,
    readLegacyProjects,
    saveStoredDatabase,
    verifySqliteFile,
    type DatabaseCatalogItem,
  } from '../database/sqlite';
  import { buildQueryPlan, isReadOnlySql, type QueryRows } from '../database/queries';
  import { registerBackupFlusher } from '../backup/registry';

  type View = 'tables' | 'relationships' | 'queries' | 'forms' | 'reports';
  type RibbonTab = 'file' | 'home' | 'create' | 'external-data' | 'database-tools';
  type StudioTab = { key: string; view: View; objectId?: string; label: string };
  type ManualState = 'ready' | 'saving' | 'saved' | 'failed';
  type DeleteRequest = { kind: 'table' | 'field' | 'record'; tableId: string; itemId: string; label: string };
  type FormFieldDraft = SavedForm['fields'][number] & { optionsText: string };

  const emptyProject: DatabaseProject = { id: '', name: 'Database', updatedAt: 0, tables: [], relationships: [], savedQueries: [], forms: [], reports: [] };
  const LAST_OPENED_DATABASE_KEY = 'nthuse-database-last-open-v1';
  const uid = (prefix: string) => `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
  const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  const blankDatabaseProject = (name: string): DatabaseProject => ({
    id: uid('database'),
    name,
    updatedAt: Date.now(),
    tables: [],
    relationships: [],
    savedQueries: [],
    forms: [],
    reports: [],
  });

  let projects = $state<DatabaseProject[]>([emptyProject]);
  let databaseList = $state<DatabaseCatalogItem[]>([]);
  let activeProjectId = $state('');
  let databaseOpened = $state(false);
  let workspaceReady = $state(false);
  let view = $state<View>('tables');
  let ribbonTab = $state<RibbonTab>('home');
  let studioTabs = $state<StudioTab[]>([]);
  let activeStudioTabKey = $state('');
  let objectSearch = $state('');
  let tableMode = $state<'datasheet' | 'design'>('datasheet');
  let selectedTableId = $state('');
  let manualState = $state<ManualState>('ready');
  let automaticState = $state<'saving' | 'current' | 'failed'>('saving');
  let message = $state('');
  let storageError = $state('');
  let deleteRequest = $state<DeleteRequest | null>(null);
  let recordDraft = $state<Record<string, string | boolean>>({});
  let editingRecordId = $state('');
  let newTableName = $state('');
  let databaseNameDraft = $state('');
  let newFieldName = $state('');
  let newFieldType = $state<FieldType>('short-text');
  let newFieldRequired = $state(false);
  let newFieldUnique = $state(false);
  let newFieldDefault = $state('');
  let newFieldMin = $state('');
  let newFieldMax = $state('');
  let recordSearch = $state('');
  let recordSortField = $state('');
  let recordSortDirection = $state<'ascending' | 'descending'>('ascending');

  let relationSourceId = $state('');
  let relationSourceFieldId = $state('');
  let relationTargetId = $state('');
  let relationTargetFieldId = $state('');
  let relationCardinality = $state<'one-to-many' | 'one-to-one'>('one-to-many');

  let queryBaseTableId = $state('');
  let querySelectedFields = $state<Array<{ tableId: string; fieldId: string }>>([]);
  let queryRelationshipIds = $state<string[]>([]);
  let queryCriteria = $state<QueryCriterion[]>([{ fieldId: '', operator: 'equals', value: '' }]);
  let queryJoin = $state<'and' | 'or'>('and');
  let querySortFieldId = $state('');
  let querySortDirection = $state<'ascending' | 'descending'>('ascending');
  let queryAggregate = $state<'none' | 'count' | 'sum' | 'avg'>('none');
  let queryAggregateFieldId = $state('');
  let querySql = $state('SELECT 1;');
  let querySaveName = $state('');
  let queryResult = $state<QueryRows>({ columns: [], rows: [] });
  let queryBusy = $state(false);
  let selectedSavedQueryId = $state('');

  let selectedFormId = $state('');
  let designingForm = $state(false);
  let formDraftId = $state('');
  let formDraftName = $state('');
  let formDraftHeading = $state('');
  let formDraftSubmitLabel = $state('Save record');
  let formDraftTableId = $state('');
  let formDraftQueryId = $state('');
  let formDraftFields = $state<FormFieldDraft[]>([]);

  let selectedReportId = $state('');
  let reportName = $state('');
  let reportTitle = $state('Database report');
  let reportTableId = $state('');
  let reportQueryId = $state('');
  let reportFieldIds = $state<string[]>([]);
  let reportGroupColumn = $state('');
  let reportSortColumn = $state('');
  let reportTotalColumn = $state('');
  let reportResult = $state<QueryRows>({ columns: [], rows: [] });
  let reportReady = $state(false);
  let reportBusy = $state(false);

  let database = $state.raw<NthuseSqliteDatabase | null>(null);
  let writeQueue: Promise<void> = Promise.resolve();
  let lastWriteError: unknown;
  let pendingSnapshot: DatabaseProject | null = null;
  let autosaveTimer: number | undefined;
  let saveRevision = 0;

  let project = $derived(projects.find((item) => item.id === activeProjectId) ?? projects[0] ?? emptyProject);
  let tables = $derived(project.tables);
  let selectedTable = $derived(tables.find((item) => item.id === selectedTableId) ?? tables[0] ?? null);
  let selectedQueryTable = $derived(tables.find((item) => item.id === queryBaseTableId) ?? tables[0] ?? null);
  let queryScopeTables = $derived.by(() => {
    if (!selectedQueryTable) return [] as DatabaseTable[];
    const included = new Map([[selectedQueryTable.id, selectedQueryTable]]);
    const pending = project.relationships.filter((item) => queryRelationshipIds.includes(item.id));
    let changed = true;
    while (changed) {
      changed = false;
      for (const relation of pending) {
        const source = tables.find((item) => item.id === relation.sourceTableId);
        const target = tables.find((item) => item.id === relation.targetTableId);
        if (!source || !target) continue;
        if (included.has(source.id) && !included.has(target.id)) { included.set(target.id, target); changed = true; }
        if (included.has(target.id) && !included.has(source.id)) { included.set(source.id, source); changed = true; }
      }
    }
    return [...included.values()];
  });
  let queryFieldOptions = $derived(queryScopeTables.flatMap((table) => table.fields.map((field) => ({ tableId: table.id, fieldId: field.id, label: `${table.name}.${field.name}`, field }))));
  let activeForm = $derived(project.forms.find((item) => item.id === selectedFormId) ?? project.forms[0] ?? null);
  let formSourceQueries = $derived(project.savedQueries.filter((item) => !(item.definition.joinRelationshipIds?.length || item.definition.joinRelationshipId)
    && (!item.definition.aggregate || item.definition.aggregate === 'none')));
  let reportTable = $derived(tables.find((item) => item.id === reportTableId) ?? selectedTable);
  let reportColumns = $derived(reportQueryId
    ? reportResult.columns
    : reportTable?.fields.filter((field) => !reportFieldIds.length || reportFieldIds.includes(field.id)).map((field) => `${reportTable!.name}.${field.name}`) ?? []);
  let visibleRecords = $derived.by(() => {
    if (!selectedTable) return [] as DatabaseRecord[];
    const needle = recordSearch.trim().toLocaleLowerCase();
    const rows = selectedTable.records.filter((row) => !needle || selectedTable.fields.some((field) => displayValue(row.values[field.id]).toLocaleLowerCase().includes(needle)));
    if (!recordSortField) return rows;
    const field = selectedTable.fields.find((item) => item.id === recordSortField);
    if (!field) return rows;
    const direction = recordSortDirection === 'ascending' ? 1 : -1;
    return rows.sort((left, right) => {
      const a = left.values[field.id];
      const b = right.values[field.id];
      if (a == null) return -direction;
      if (b == null) return direction;
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction;
      return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }) * direction;
    });
  });
  let reportGroups = $derived.by(() => {
    if (!reportReady) return [] as [string, FieldValue[][]][];
    const index = reportResult.columns.indexOf(reportGroupColumn);
    const groups = new Map<string, FieldValue[][]>();
    for (const row of reportResult.rows) {
      const label = index < 0 ? 'All records' : String(row[index] ?? '(empty)');
      groups.set(label, [...(groups.get(label) ?? []), row]);
    }
    return [...groups.entries()];
  });

  function setOpenProject(id: string, activeDatabase: NthuseSqliteDatabase, nextProject: DatabaseProject) {
    database = activeDatabase;
    activeProjectId = id;
    projects = [nextProject];
    databaseOpened = true;
    databaseNameDraft = nextProject.name;
    selectedTableId = nextProject.tables[0]?.id ?? '';
    tableMode = 'datasheet';
    queryBaseTableId = nextProject.tables.find((item) => item.name === 'Enrolments')?.id ?? nextProject.tables[0]?.id ?? '';
    querySelectedFields = [];
    queryRelationshipIds = [];
    queryCriteria = [{ fieldId: '', operator: 'equals', value: '' }];
    queryResult = { columns: [], rows: [] };
    selectedSavedQueryId = '';
    selectedFormId = nextProject.forms[0]?.id ?? '';
    selectedReportId = nextProject.reports[0]?.id ?? '';
    reportTableId = nextProject.tables[0]?.id ?? '';
    reportQueryId = '';
    reportReady = false;
    manualState = 'ready';
    automaticState = 'current';
    storageError = '';
    message = '';
    studioTabs = [];
    activeStudioTabKey = '';
    if (nextProject.tables[0]) registerStudioTab('tables', nextProject.tables[0].id);
    try {
      localStorage.setItem(LAST_OPENED_DATABASE_KEY, id);
    } catch {
      storageError = 'Could not remember the last-opened database. Your saved databases were not changed.';
    }
  }

  function studioTabKey(nextView: View, objectId?: string): string {
    if (nextView === 'tables') return `table:${objectId ?? selectedTableId}`;
    if (nextView === 'queries') return objectId ? `query:${objectId}` : 'query:new';
    if (nextView === 'forms') return objectId ? `form:${objectId}` : 'form:new';
    if (nextView === 'reports') return objectId ? `report:${objectId}` : 'report:new';
    return 'relationships';
  }

  function registerStudioTab(nextView: View, objectId?: string) {
    const key = studioTabKey(nextView, objectId);
    const table = tables.find((item) => item.id === objectId);
    const query = project.savedQueries.find((item) => item.id === objectId);
    const form = project.forms.find((item) => item.id === objectId);
    const report = project.reports.find((item) => item.id === objectId);
    const label = nextView === 'tables' ? table?.name ?? 'Datasheet'
      : nextView === 'queries' ? query?.name ?? 'New Query'
      : nextView === 'forms' ? form?.name ?? 'New Form'
      : nextView === 'reports' ? report?.name ?? 'New Report'
      : 'Relationships';
    if (!studioTabs.some((item) => item.key === key)) {
      studioTabs = [...studioTabs, { key, view: nextView, objectId, label }];
    } else {
      studioTabs = studioTabs.map((item) => item.key === key ? { ...item, label } : item);
    }
    activeStudioTabKey = key;
  }

  function openStudioObject(nextView: View, objectId?: string) {
    view = nextView;
    if (nextView === 'tables') {
      selectedTableId = objectId ?? tables[0]?.id ?? '';
      tableMode = 'datasheet';
    } else if (nextView === 'queries') {
      if (objectId) void openSavedQuery(objectId);
      else {
        selectedSavedQueryId = '';
        querySaveName = '';
        if (selectedQueryTable) selectQueryTable(selectedQueryTable.id);
      }
    } else if (nextView === 'forms' && objectId) {
      selectForm(objectId);
    } else if (nextView === 'reports' && objectId) {
      openSavedReport(objectId);
    }
    registerStudioTab(nextView, objectId);
  }

  function activateStudioTab(tab: StudioTab) {
    view = tab.view;
    activeStudioTabKey = tab.key;
    if (tab.view === 'tables') {
      selectedTableId = tab.objectId ?? '';
      tableMode = 'datasheet';
    } else if (tab.view === 'queries' && tab.objectId) {
      void openSavedQuery(tab.objectId);
    } else if (tab.view === 'forms' && tab.objectId) {
      selectForm(tab.objectId);
    } else if (tab.view === 'reports' && tab.objectId) {
      openSavedReport(tab.objectId);
    }
  }

  function closeStudioTab(key: string) {
    const closingActive = activeStudioTabKey === key;
    studioTabs = studioTabs.filter((item) => item.key !== key);
    if (closingActive) {
      const next = studioTabs.at(-1);
      if (next) activateStudioTab(next);
      else openStudioObject('tables', selectedTableId || tables[0]?.id);
    }
  }

  function startNewQuery() {
    ribbonTab = 'create';
    view = 'queries';
    selectedSavedQueryId = '';
    querySaveName = '';
    if (selectedQueryTable) selectQueryTable(selectedQueryTable.id);
    registerStudioTab('queries');
  }

  function startNewForm() {
    view = 'forms';
    selectedFormId = '';
    registerStudioTab('forms');
    startFormDesigner();
  }

  function startNewReport() {
    view = 'reports';
    selectedReportId = '';
    reportName = '';
    reportTitle = 'Database report';
    reportQueryId = '';
    reportTableId = selectedTableId || tables[0]?.id || '';
    reportFieldIds = [];
    reportReady = false;
    registerStudioTab('reports');
  }

  function focusRecordSearch() {
    view = 'tables';
    tableMode = 'datasheet';
    document.querySelector<HTMLInputElement>('[aria-label="Search records"]')?.focus();
  }

  async function flushAutosave() {
    if (autosaveTimer !== undefined) window.clearTimeout(autosaveTimer);
    autosaveTimer = undefined;
    if (pendingSnapshot) {
      const snapshot = pendingSnapshot;
      pendingSnapshot = null;
      await queueWrite(snapshot);
    }
    await writeQueue;
    if (lastWriteError !== undefined) {
      throw lastWriteError instanceof Error
        ? lastWriteError
        : new Error('Pending database changes could not be saved before backup.');
    }
  }

  function queueWrite(snapshot: DatabaseProject): Promise<void> {
    const target = database;
    if (!target) return Promise.reject(new Error('Open a database before saving changes.'));
    const task = writeQueue.then(async () => {
      persistProjectInSqlite(target, snapshot);
      await saveStoredDatabase(target, snapshot);
      databaseList = await listDatabases();
    });
    writeQueue = task.then(
      () => { lastWriteError = undefined; },
      (error: unknown) => { lastWriteError = error; },
    );
    return task;
  }

  function scheduleAutosave(snapshot: DatabaseProject) {
    saveRevision += 1;
    const revision = saveRevision;
    pendingSnapshot = clone(snapshot);
    automaticState = 'saving';
    if (autosaveTimer !== undefined) window.clearTimeout(autosaveTimer);
    autosaveTimer = window.setTimeout(() => {
      autosaveTimer = undefined;
      const latest = pendingSnapshot;
      pendingSnapshot = null;
      if (!latest) return;
      void queueWrite(latest).then(() => {
        if (revision === saveRevision) automaticState = 'current';
      }).catch((error) => {
        if (revision === saveRevision) {
          automaticState = 'failed';
          storageError = error instanceof Error ? error.message : 'Automatic database storage failed.';
        }
      });
    }, 450);
  }

  function updateProject(change: (current: DatabaseProject) => DatabaseProject) {
    const updated = { ...change(project), updatedAt: Date.now() };
    projects = [updated];
    manualState = 'ready';
    message = '';
    storageError = '';
    scheduleAutosave(updated);
  }

  async function manualSave() {
    if (!databaseOpened || !database) return;
    manualState = 'saving';
    const revision = saveRevision;
    const snapshot = clone(project);
    pendingSnapshot = null;
    if (autosaveTimer !== undefined) window.clearTimeout(autosaveTimer);
    autosaveTimer = undefined;
    try {
      await queueWrite(snapshot);
      if (revision === saveRevision) {
        manualState = 'saved';
        automaticState = 'current';
        storageError = '';
      }
    } catch (error) {
      manualState = 'failed';
      automaticState = 'failed';
      storageError = error instanceof Error ? error.message : 'Save failed. This database could not be stored on this device.';
    }
  }

  async function closeCurrentDatabase() {
    await flushAutosave();
    database?.close();
    database = null;
    databaseOpened = false;
    activeProjectId = '';
    projects = [emptyProject];
    studioTabs = [];
    activeStudioTabKey = '';
    manualState = 'ready';
    automaticState = 'current';
  }

  async function openSavedDatabase(id: string) {
    if (!id) return;
    if (database && activeProjectId === id) return;
    try {
      await closeCurrentDatabase();
      const stored = await getStoredDatabase(id);
      if (!stored) throw new Error('This database is no longer in Nthuse browser storage.');
      const opened = await openProjectDatabase(id, stored.name, stored.bytes);
      const hasMetadata = opened.database.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = '__nthuse_workspace'").length > 0;
      if (!hasMetadata) {
        attachMetadataForOpen(opened.database, opened.project);
        await saveStoredDatabase(opened.database, opened.project);
      }
      setOpenProject(id, opened.database, opened.project);
    } catch (error) {
      storageError = error instanceof Error ? error.message : 'Could not open this database.';
    }
  }

  function attachMetadataForOpen(activeDatabase: NthuseSqliteDatabase, activeProject: DatabaseProject) {
    attachProjectMetadata(activeDatabase, activeProject);
  }

  async function createDatabase(name: string, sample = false) {
    try {
      await closeCurrentDatabase();
      const nextProject: DatabaseProject = sample
        ? { ...createSampleProject(), id: uid('database'), name: name.trim() || 'BGCSE Practice Library', updatedAt: Date.now() }
        : blankDatabaseProject(name.trim() || `Database ${databaseList.length + 1}`);
      const activeDatabase = await NthuseSqliteDatabase.create();
      persistProjectInSqlite(activeDatabase, nextProject);
      await saveStoredDatabase(activeDatabase, nextProject);
      databaseList = await listDatabases();
      setOpenProject(nextProject.id, activeDatabase, nextProject);
      view = 'tables';
    } catch (error) {
      storageError = error instanceof Error ? error.message : 'Could not create this database.';
    }
  }

  async function initializeWorkspace() {
    try {
      databaseList = await listDatabases();
      if (!databaseList.length) {
        const legacy = await readLegacyProjects();
        if (legacy.length) {
          for (const oldProject of legacy) {
            const migrated = { ...oldProject, savedQueries: oldProject.savedQueries ?? [], forms: oldProject.forms ?? [], reports: oldProject.reports ?? [] };
            const activeDatabase = await NthuseSqliteDatabase.create();
            persistProjectInSqlite(activeDatabase, migrated);
            await saveStoredDatabase(activeDatabase, migrated);
            activeDatabase.close();
          }
          databaseList = await listDatabases();
        }
      }
      let initialDatabase = databaseList.find((item) => item.id === localStorage.getItem(LAST_OPENED_DATABASE_KEY));
      if (!initialDatabase) {
        const blank = blankDatabaseProject(databaseList.length ? `Database ${databaseList.length + 1}` : 'Database');
        const activeDatabase = await NthuseSqliteDatabase.create();
        persistProjectInSqlite(activeDatabase, blank);
        await saveStoredDatabase(activeDatabase, blank);
        activeDatabase.close();
        databaseList = await listDatabases();
        initialDatabase = databaseList.find((item) => item.id === blank.id);
      }
      if (initialDatabase) {
        const stored = await getStoredDatabase(initialDatabase.id);
        if (!stored) throw new Error('The saved database could not be found.');
        const opened = await openProjectDatabase(initialDatabase.id, initialDatabase.name, stored.bytes);
        setOpenProject(initialDatabase.id, opened.database, opened.project);
      }
    } catch (error) {
      storageError = error instanceof Error ? error.message : 'Nthuse Database could not open local storage.';
      automaticState = 'failed';
    } finally {
      workspaceReady = true;
    }
  }

  function renameDatabase() {
    const name = databaseNameDraft.trim();
    if (!name) { storageError = 'Enter a database name.'; return; }
    updateProject((current) => ({ ...current, name }));
    message = 'Database renamed.';
  }

  function createNewTable() {
    try {
      const next = createTable(project, newTableName || `Table ${tables.length + 1}`);
      const added = next.tables.at(-1)!;
      updateProject(() => next);
      selectedTableId = added.id;
      tableMode = 'datasheet';
      view = 'tables';
      registerStudioTab('tables', added.id);
      newTableName = '';
    } catch (error) { storageError = error instanceof Error ? error.message : 'Could not create the table.'; }
  }

  function addNewField() {
    if (!selectedTable) return;
    try {
      const defaultValue = newFieldDefault.trim() === '' ? undefined : validateFieldInput(
        { id: 'default', name: newFieldName || 'Field', type: newFieldType }, newFieldDefault,
      );
      const minValue = newFieldMin.trim() === '' ? undefined : Number(newFieldMin);
      const maxValue = newFieldMax.trim() === '' ? undefined : Number(newFieldMax);
      if ((minValue != null && !Number.isFinite(minValue)) || (maxValue != null && !Number.isFinite(maxValue))) throw new Error('Minimum and maximum values must be numbers.');
      if (minValue != null && maxValue != null && minValue > maxValue) throw new Error('Minimum cannot be greater than maximum.');
      updateProject((current) => addField(current, selectedTable.id, {
        name: newFieldName,
        type: newFieldType,
        required: newFieldRequired,
        unique: newFieldUnique,
        defaultValue,
        minValue,
        maxValue,
      }));
      newFieldName = '';
      newFieldRequired = false;
      newFieldUnique = false;
      newFieldDefault = '';
      newFieldMin = '';
      newFieldMax = '';
    } catch (error) { storageError = error instanceof Error ? error.message : 'Could not add the field.'; }
  }

  function updateTableName(event: Event) {
    if (!selectedTable) return;
    const input = event.currentTarget as HTMLInputElement;
    try {
      updateProject((current) => renameTable(current, selectedTable.id, input.value));
      registerStudioTab('tables', selectedTable.id);
    }
    catch (error) { input.value = selectedTable.name; storageError = error instanceof Error ? error.message : 'Could not rename the table.'; }
  }

  function updateFieldName(fieldItem: DatabaseField, event: Event) {
    if (!selectedTable) return;
    const input = event.currentTarget as HTMLInputElement;
    try { updateProject((current) => renameField(current, selectedTable.id, fieldItem.id, input.value)); }
    catch (error) { input.value = fieldItem.name; storageError = error instanceof Error ? error.message : 'Could not rename the field.'; }
  }

  function confirmDelete() {
    if (!deleteRequest) return;
    const request = deleteRequest;
    try {
      if (request.kind === 'table') {
        updateProject((current) => deleteTable(current, request.tableId));
        studioTabs = studioTabs.filter((item) => item.key !== `table:${request.tableId}`);
        if (selectedTableId === request.tableId) selectedTableId = tables.find((item) => item.id !== request.tableId)?.id ?? '';
        if (selectedTableId) registerStudioTab('tables', selectedTableId);
      } else if (request.kind === 'field') {
        updateProject((current) => removeField(current, request.tableId, request.itemId));
      } else {
        updateProject((current) => deleteRecord(current, request.tableId, request.itemId));
      }
      message = `${request.label} deleted.`;
    } catch (error) { storageError = error instanceof Error ? error.message : 'Could not delete this item.'; }
    deleteRequest = null;
  }

  function openRecordForm(record: DatabaseRecord | null = null) {
    if (!selectedTable) return;
    editingRecordId = record?.id ?? '';
    recordDraft = Object.fromEntries(selectedTable.fields.map((fieldItem) => {
      const value = record?.values[fieldItem.id];
      return [fieldItem.id, fieldItem.type === 'yes-no' ? Boolean(value) : String(value ?? '')];
    }));
    message = '';
  }

  function showRecordDialog(dialog: HTMLDialogElement) {
    dialog.showModal();
    return {
      destroy() {
        if (dialog.open) dialog.close();
      },
    };
  }

  function saveRecord(event: SubmitEvent) {
    event.preventDefault();
    if (!selectedTable) return;
    try {
      const values: Record<string, FieldValue> = {};
      const formFieldIds = view === 'forms' && activeForm
        ? new Set(activeForm.fields.filter((item) => item.visible).map((item) => item.fieldId))
        : null;
      for (const fieldItem of selectedTable.fields) {
        if (formFieldIds && !formFieldIds.has(fieldItem.id)) continue;
        if (fieldItem.type === 'auto-number') continue;
        values[fieldItem.id] = validateFieldInput(fieldItem, recordDraft[fieldItem.id] ?? '');
      }
      updateProject((current) => editingRecordId
        ? updateRecord(current, selectedTable.id, editingRecordId, values)
        : addRecord(current, selectedTable.id, values));
      message = editingRecordId ? 'Record updated.' : 'Record added.';
      editingRecordId = '';
      recordDraft = {};
    } catch (error) { storageError = error instanceof Error ? error.message : 'Check the record values and try again.'; }
  }

  function addRelationship() {
    try {
      updateProject((current) => createRelationship(current, {
        sourceTableId: relationSourceId,
        sourceFieldId: relationSourceFieldId,
        targetTableId: relationTargetId,
        targetFieldId: relationTargetFieldId,
        cardinality: relationCardinality,
      }));
      message = 'Relationship added. SQLite will enforce its foreign key.';
    } catch (error) { storageError = error instanceof Error ? error.message : 'Could not create the relationship.'; }
  }

  function fieldValue(table: DatabaseTable, fieldId: string): DatabaseField | undefined {
    return table.fields.find((item) => item.id === fieldId);
  }

  function displayValue(value: unknown): string {
    if (value == null) return '';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    return String(value);
  }

  function queryValue(value: unknown): FieldValue {
    if (value instanceof Uint8Array) return `[Binary data: ${value.byteLength} bytes]`;
    if (value == null) return null;
    return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : String(value);
  }

  function toggleId(list: string[], id: string, update: (next: string[]) => void) {
    update(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  function buildCurrentQuery(): QueryDefinition {
    if (!selectedQueryTable) throw new Error('Create a table before building a query.');
    return {
      tableId: selectedQueryTable.id,
      fieldIds: querySelectedFields.filter((field) => field.tableId === selectedQueryTable.id).map((field) => field.fieldId),
      selectedFields: querySelectedFields.length ? querySelectedFields : undefined,
      criteria: queryCriteria,
      join: queryJoin,
      sortFieldId: querySortFieldId,
      sortDirection: querySortDirection,
      joinRelationshipIds: queryRelationshipIds,
      aggregate: queryAggregate,
      aggregateFieldId: queryAggregateFieldId,
    };
  }

  async function runVisualQuery() {
    if (!database) return;
    queryBusy = true;
    storageError = '';
    try {
      const plan = buildQueryPlan(project, buildCurrentQuery());
      querySql = `${plan.sql};`;
      const rows = database.query(plan.sql, plan.values);
      queryResult = { columns: plan.columns, rows: rows.map((row) => plan.columns.map((column) => queryValue(row[column]))) };
    } catch (error) { storageError = error instanceof Error ? error.message : 'The query could not run.'; }
    finally { queryBusy = false; }
  }

  function selectQueryTable(id: string) {
    queryBaseTableId = id;
    querySelectedFields = [];
    queryRelationshipIds = [];
    queryCriteria = [{ fieldId: '', operator: 'equals', value: '' }];
    querySortFieldId = '';
    queryResult = { columns: [], rows: [] };
    selectedSavedQueryId = '';
  }

  function saveQuery() {
    try {
      const plan = buildQueryPlan(project, buildCurrentQuery());
      const name = querySaveName.trim();
      if (!name) throw new Error('Enter a name for this query before saving it.');
      const saved: SavedQuery = { id: uid('query'), name, definition: buildCurrentQuery(), sql: plan.sql };
      updateProject((current) => ({ ...current, savedQueries: [...(current.savedQueries ?? []), saved] }));
      selectedSavedQueryId = saved.id;
      querySql = `${plan.sql};`;
      registerStudioTab('queries', saved.id);
      message = `Query “${name}” saved in this database.`;
      querySaveName = '';
    } catch (error) { storageError = error instanceof Error ? error.message : 'Could not save the query.'; }
  }

  async function openSavedQuery(id: string) {
    const saved = project.savedQueries.find((item) => item.id === id);
    if (!saved) return;
    selectedSavedQueryId = id;
    view = 'queries';
    registerStudioTab('queries', id);
    queryBaseTableId = saved.definition.tableId;
    querySelectedFields = saved.definition.selectedFields ?? [];
    queryRelationshipIds = saved.definition.joinRelationshipIds ?? (saved.definition.joinRelationshipId ? [saved.definition.joinRelationshipId] : []);
    queryCriteria = saved.definition.criteria?.length ? saved.definition.criteria.map((item) => ({ ...item })) : [{ fieldId: '', operator: 'equals', value: '' }];
    queryJoin = saved.definition.join;
    querySortFieldId = saved.definition.sortFieldId;
    querySortDirection = saved.definition.sortDirection;
    queryAggregate = saved.definition.aggregate ?? 'none';
    queryAggregateFieldId = saved.definition.aggregateFieldId ?? '';
    await runVisualQuery();
  }

  async function runSqlEditor() {
    if (!database) return;
    if (!isReadOnlySql(querySql)) {
      storageError = 'The SQL learning area runs one read-only SELECT, WITH or EXPLAIN query at a time.';
      return;
    }
    queryBusy = true;
    storageError = '';
    try {
      const result = database.exec(querySql.replace(/;\s*$/, ''));
      const last = result.at(-1);
      queryResult = last ? { columns: last.columns, rows: last.values.map((row) => row.map(queryValue)) } : { columns: [], rows: [] };
    } catch (error) { storageError = error instanceof Error ? error.message : 'The SQL query could not run.'; }
    finally { queryBusy = false; }
  }

  function formControlFor(field: DatabaseField): FormControl {
    if (field.type === 'yes-no') return 'checkbox';
    if (field.type === 'long-text') return 'textarea';
    if (['integer', 'decimal', 'number', 'currency', 'auto-number'].includes(field.type)) return 'number';
    if (field.type === 'date-time') return 'date';
    return project.relationships.some((relation) => relation.sourceTableId === selectedTableId && relation.sourceFieldId === field.id) ? 'select' : 'text';
  }

  function startFormDesigner(existing?: SavedForm) {
    const tableId = existing?.tableId ?? selectedTable?.id ?? tables[0]?.id ?? '';
    const table = tables.find((item) => item.id === tableId);
    if (!table) { storageError = 'Create a table before designing a form.'; return; }
    formDraftId = existing?.id ?? '';
    formDraftName = existing?.name ?? `${table.name} entry form`;
    formDraftHeading = existing?.heading ?? table.name;
    formDraftSubmitLabel = existing?.submitLabel ?? 'Save record';
    formDraftTableId = tableId;
    formDraftQueryId = existing?.queryId ?? '';
    const sourceQuery = project.savedQueries.find((item) => item.id === formDraftQueryId);
    const fieldIds = sourceQuery
      ? sourceQuery.definition.selectedFields?.filter((item) => item.tableId === table.id).map((item) => item.fieldId)
        ?? sourceQuery.definition.fieldIds
      : undefined;
    const sourceFields = fieldIds?.length ? table.fields.filter((field) => fieldIds.includes(field.id)) : table.fields;
    formDraftFields = existing?.fields.map((field) => ({ ...field, optionsText: '' }))
      ?? sourceFields.map((field) => ({ fieldId: field.id, label: field.name, control: formControlFor(field), required: Boolean(field.required), visible: true, optionsText: '' }));
    designingForm = true;
  }

  function saveFormDesign() {
    const table = tables.find((item) => item.id === formDraftTableId);
    if (!table) { storageError = 'Choose a table for this form.'; return; }
    if (!formDraftName.trim()) { storageError = 'Enter a name for this form.'; return; }
    const fields = formDraftFields.filter((field) => table.fields.some((candidate) => candidate.id === field.fieldId))
      .map(({ optionsText, ...field }) => field);
    const saved: SavedForm = {
      id: formDraftId || uid('form'), name: formDraftName.trim(), tableId: table.id,
      queryId: formDraftQueryId || undefined,
      heading: formDraftHeading.trim() || formDraftName.trim(), submitLabel: formDraftSubmitLabel.trim() || 'Save record', fields,
    };
    updateProject((current) => ({ ...current, forms: formDraftId
      ? current.forms.map((item) => item.id === formDraftId ? saved : item)
      : [...current.forms, saved] }));
    selectedFormId = saved.id;
    view = 'forms';
    selectedTableId = saved.tableId;
    designingForm = false;
    registerStudioTab('forms', saved.id);
    message = `Form “${saved.name}” saved.`;
  }

  function setFormTable(tableId: string) {
    formDraftQueryId = '';
    formDraftTableId = tableId;
    const table = tables.find((item) => item.id === tableId);
    if (!table) return;
    formDraftFields = table.fields.map((field) => ({ fieldId: field.id, label: field.name, control: formControlFor(field), required: Boolean(field.required), visible: true, optionsText: '' }));
  }

  function setFormQuery(queryId: string) {
    formDraftQueryId = queryId;
    const query = formSourceQueries.find((item) => item.id === queryId);
    if (!query) return;
    const table = tables.find((item) => item.id === query.definition.tableId);
    if (!table) { storageError = 'The query source table no longer exists.'; return; }
    formDraftTableId = table.id;
    const fieldIds = query.definition.selectedFields?.filter((item) => item.tableId === table.id).map((item) => item.fieldId)
      ?? query.definition.fieldIds;
    const fields = fieldIds.length ? table.fields.filter((item) => fieldIds.includes(item.id)) : table.fields;
    if (!fields.length) { storageError = 'Choose a saved query that returns fields from its starting table.'; return; }
    formDraftFields = fields.map((field) => ({ fieldId: field.id, label: field.name, control: formControlFor(field), required: Boolean(field.required), visible: true, optionsText: '' }));
    storageError = '';
  }

  function getFormRecords(form: SavedForm, table: DatabaseTable): DatabaseRecord[] {
    const query = project.savedQueries.find((item) => item.id === form.queryId);
    if (!query || query.definition.tableId !== table.id) return table.records;
    return runQuery(project, { ...query.definition, fieldIds: table.fields.map((item) => item.id) });
  }

  function getFormOptions(fieldItem: DatabaseField): Array<{ value: string; label: string }> {
    const relation = project.relationships.find((item) => item.sourceTableId === selectedTableId && item.sourceFieldId === fieldItem.id);
    if (!relation) return [];
    const targetTable = tables.find((item) => item.id === relation.targetTableId);
    const targetField = targetTable?.fields.find((item) => item.id === relation.targetFieldId);
    if (!targetTable || !targetField) return [];
    const labelField = targetTable.fields.find((item) => item.id !== targetField.id) ?? targetField;
    return targetTable.records.map((row) => ({ value: displayValue(row.values[targetField.id]), label: `${displayValue(row.values[labelField.id])} (${displayValue(row.values[targetField.id])})` }));
  }

  function selectForm(id: string) {
    selectedFormId = id;
    view = 'forms';
    registerStudioTab('forms', id);
    const form = project.forms.find((item) => item.id === id);
    if (form) {
      selectedTableId = form.tableId;
      recordDraft = {};
      editingRecordId = '';
    }
  }

  function setFormRecord(id: string) {
    const row = selectedTable?.records.find((item) => item.id === id) ?? null;
    openRecordForm(row);
  }

  function currentReportDefinition(): SavedReport {
    return {
      id: selectedReportId || uid('report'),
      name: reportName.trim() || reportTitle.trim() || 'Database report',
      title: reportTitle.trim() || 'Database report',
      tableId: reportTable?.id ?? '',
      queryId: reportQueryId || undefined,
      fieldIds: reportFieldIds,
      groupFieldId: reportGroupColumn,
      sortFieldId: reportSortColumn,
      totalFieldId: reportTotalColumn || undefined,
      groupColumn: reportGroupColumn,
      sortColumn: reportSortColumn,
      totalColumn: reportTotalColumn || undefined,
      heading: reportTitle.trim(),
    };
  }

  function selectReportSource(queryId: string) {
    reportQueryId = queryId;
    reportReady = false;
    if (queryId) {
      const query = project.savedQueries.find((item) => item.id === queryId);
      if (query) reportTableId = query.definition.tableId;
    } else {
      reportFieldIds = [];
    }
  }

  async function refreshReport() {
    if (!database) return;
    reportBusy = true;
    storageError = '';
    try {
      if (reportQueryId) {
        const query = project.savedQueries.find((item) => item.id === reportQueryId);
        if (!query) throw new Error('Choose a saved query for this report.');
        const plan = buildQueryPlan(project, query.definition);
        const rows = database.query(plan.sql, plan.values);
        reportResult = { columns: plan.columns, rows: rows.map((row) => plan.columns.map((column) => queryValue(row[column]))) };
      } else {
        const table = tables.find((item) => item.id === reportTableId);
        if (!table) throw new Error('Choose a table or saved query for this report.');
        const fields = reportFieldIds.length ? reportFieldIds : table.fields.map((item) => item.id);
        const definition: QueryDefinition = {
          tableId: table.id, fieldIds: fields, criteria: [], join: 'and', sortFieldId: reportSortColumn || table.fields[0]?.id || '',
          sortDirection: 'ascending', aggregate: 'none',
        };
        const plan = buildQueryPlan(project, definition);
        const rows = database.query(plan.sql, plan.values);
        reportResult = { columns: plan.columns, rows: rows.map((row) => plan.columns.map((column) => queryValue(row[column]))) };
      }
      reportReady = true;
    } catch (error) { storageError = error instanceof Error ? error.message : 'Report preview could not be created.'; }
    finally { reportBusy = false; }
  }

  function saveReport() {
    const saved = currentReportDefinition();
    if (!saved.tableId) { storageError = 'Choose a table or saved query for this report.'; return; }
    updateProject((current) => ({ ...current, reports: selectedReportId
      ? current.reports.map((item) => item.id === selectedReportId ? saved : item)
      : [...current.reports, saved] }));
    selectedReportId = saved.id;
    view = 'reports';
    registerStudioTab('reports', saved.id);
    message = `Report “${saved.name}” saved.`;
  }

  function openSavedReport(id: string) {
    const report = project.reports.find((item) => item.id === id);
    if (!report) return;
    selectedReportId = report.id;
    view = 'reports';
    registerStudioTab('reports', report.id);
    reportName = report.name;
    reportTitle = report.title;
    reportTableId = report.tableId;
    reportQueryId = report.queryId ?? '';
    reportFieldIds = [...report.fieldIds];
    reportGroupColumn = report.groupColumn ?? report.groupFieldId;
    reportSortColumn = report.sortColumn ?? report.sortFieldId;
    reportTotalColumn = report.totalColumn ?? report.totalFieldId ?? '';
    void refreshReport();
  }

  async function exportReportPdf() {
    await refreshReport();
    if (!reportReady) return;
    try {
      const { jsPDF } = await import('jspdf');
      const report = document.querySelector<HTMLElement>('.print-report');
      if (!report) throw new Error('The report preview is not available for PDF export.');
      const columnLabel = (column: string) => {
        const separator = column.indexOf('.');
        return separator < 0 ? column : column.slice(separator + 1);
      };
      const clone = report.cloneNode(true) as HTMLElement;
      const headings = clone.querySelectorAll('thead th');
      headings.forEach((heading, index) => {
        const column = reportResult.columns[index % reportResult.columns.length];
        if (column) heading.textContent = columnLabel(column);
      });
      for (const heading of clone.querySelectorAll('.report-group h4')) {
        const text = heading.textContent ?? '';
        const separator = text.indexOf(':');
        if (separator >= 0) heading.textContent = `${columnLabel(reportGroupColumn)}${text.slice(separator)}`;
      }
      for (const total of clone.querySelectorAll('.report-total')) {
        const text = total.textContent ?? '';
        const separator = text.indexOf(':');
        if (separator >= 0) total.textContent = `Group total · ${columnLabel(reportTotalColumn)}${text.slice(separator)}`;
      }

      const wide = reportResult.columns.length > 5;
      const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: wide ? 'landscape' : 'portrait' });
      const margin = 32;
      const contentWidth = pdf.internal.pageSize.getWidth() - margin * 2;
      const contentWidthPx = Math.floor(contentWidth);
      const stage = document.createElement('div');
      Object.assign(stage.style, {
        position: 'fixed',
        left: '-100000px',
        top: '0',
        width: `${contentWidthPx}px`,
        background: '#fff',
      });
      Object.assign(clone.style, { boxSizing: 'border-box', width: '100%', maxWidth: 'none', margin: '0' });
      clone.querySelectorAll('.table-scroll').forEach((container) => {
        Object.assign((container as HTMLElement).style, { maxWidth: 'none', overflow: 'visible' });
      });
      clone.querySelectorAll('.record-table').forEach((table) => {
        Object.assign((table as HTMLTableElement).style, {
          width: '100%',
          minWidth: '0',
          tableLayout: 'fixed',
          borderCollapse: 'collapse',
        });
      });
      clone.querySelectorAll('th, td').forEach((cell) => {
        Object.assign((cell as HTMLElement).style, {
          minWidth: '0',
          padding: wide ? '4px' : '6px',
          whiteSpace: 'normal',
          overflowWrap: 'anywhere',
          border: '1px solid #cbd2d5',
          fontSize: wide ? '10px' : '12px',
        });
      });
      clone.querySelectorAll('tr').forEach((row) => {
        (row as HTMLElement).style.breakInside = 'avoid';
      });
      stage.append(clone);
      document.body.append(stage);
      try {
        await pdf.html(clone, {
          margin,
          width: contentWidth,
          windowWidth: contentWidthPx,
          autoPaging: 'text',
          html2canvas: { backgroundColor: '#fff', logging: false, scale: 1 },
        });
      } finally {
        stage.remove();
      }
      pdf.save(`${(reportTitle || 'Nthuse report').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '')}.pdf`);
      message = 'Report PDF exported.';
    } catch (error) { storageError = error instanceof Error ? error.message : 'The report could not be exported as PDF.'; }
  }

  async function exportDatabase() {
    if (!database) return;
    try {
      await manualSave();
      if (manualState === 'failed') return;
      const bytes = database.exportBytes();
      const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'application/vnd.sqlite3' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${(project.name || 'Nthuse Database').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '')}.sqlite`;
      anchor.click();
      URL.revokeObjectURL(url);
      message = 'SQLite database file exported.';
    } catch (error) { storageError = error instanceof Error ? error.message : 'Database export failed.'; }
  }

  function exportTableCsv() {
    if (!selectedTable) return;
    const content = encodeCsv([
      selectedTable.fields.map((field) => field.name),
      ...visibleRecords.map((record) => selectedTable.fields.map((field) => record.values[field.id] ?? '')),
    ]);
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${selectedTable.name.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '')}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    message = `CSV copy exported from ${selectedTable.name}.`;
  }

  function csvFieldType(values: string[]): FieldType {
    const filled = values.filter((value) => value.trim() !== '');
    if (filled.length && filled.every((value) => /^-?\d+$/.test(value.trim()))) return 'integer';
    if (filled.length && filled.every((value) => /^-?(?:\d+\.?\d*|\.\d+)$/.test(value.trim()))) return 'decimal';
    if (filled.length && filled.every((value) => /^(?:true|false|yes|no)$/i.test(value.trim()))) return 'yes-no';
    return 'short-text';
  }

  async function importCsvTable(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { storageError = 'CSV imports are limited to 20 MB on this device.'; return; }
    try {
      const rows = parseCsv(await file.text());
      if (!rows.length || !rows[0].some((item) => item.trim())) throw new Error('The CSV file must start with a header row.');
      const headers = rows[0].map((header, index) => header.trim() || `Field ${index + 1}`);
      const uniqueHeaders: string[] = [];
      for (const [index, header] of headers.entries()) {
        let name = header;
        if (name.toLocaleLowerCase() === 'id') name = 'Source ID';
        let suffix = 2;
        while (uniqueHeaders.some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
          name = `${header} ${suffix++}`;
        }
        if (name.toLocaleLowerCase() === 'source id' && uniqueHeaders.some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) name = `Source ID ${index + 1}`;
        uniqueHeaders.push(name);
      }
      const dataRows = rows.slice(1);
      const unevenRow = dataRows.findIndex((row) => row.length !== headers.length);
      if (unevenRow >= 0) throw new Error(`CSV row ${unevenRow + 2} has ${dataRows[unevenRow].length} values; expected ${headers.length}.`);
      const fileTableName = file.name.replace(/\.csv$/i, '').trim() || 'Imported CSV';
      if (tables.some((table) => table.name.toLocaleLowerCase() === fileTableName.toLocaleLowerCase())) {
        throw new Error(`A table named “${fileTableName}” already exists. Rename the CSV file and try again.`);
      }

      let next = createTable(project, fileTableName);
      const createdTable = next.tables.at(-1)!;
      for (const [index, name] of uniqueHeaders.entries()) {
        next = addField(next, createdTable.id, {
          name,
          type: csvFieldType(dataRows.map((row) => row[index] ?? '')),
        });
      }
      const importedTable = next.tables.find((item) => item.id === createdTable.id)!;
      for (const row of dataRows) {
        const values = Object.fromEntries(importedTable.fields.filter((field) => !field.primaryKey).map((field, index) => {
          const raw = row[index] ?? '';
          const value = raw.trim() === '' ? null
            : field.type === 'integer' || field.type === 'decimal' ? Number(raw.trim())
            : field.type === 'yes-no' ? /^(?:true|yes)$/i.test(raw.trim())
            : raw;
          return [field.id, value];
        }));
        next = addRecord(next, createdTable.id, values);
      }
      updateProject(() => next);
      selectedTableId = createdTable.id;
      tableMode = 'datasheet';
      view = 'tables';
      registerStudioTab('tables', createdTable.id);
      ribbonTab = 'home';
      message = `${dataRows.length} records imported from ${file.name}.`;
      storageError = '';
    } catch (error) { storageError = error instanceof Error ? error.message : 'This CSV file could not be imported.'; }
  }

  async function importDatabase(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 32 * 1024 * 1024) { storageError = 'SQLite imports are limited to 32 MB on this device.'; return; }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      await verifySqliteFile(bytes);
      await closeCurrentDatabase();
      const id = uid('database');
      const name = file.name.replace(/\.(?:sqlite|sqlite3|db)$/i, '') || 'Imported database';
      const opened = await getProjectFromBytes(bytes, name, id);
      const imported = { ...opened.project, id, name, updatedAt: Date.now(), savedQueries: opened.project.savedQueries ?? [], forms: opened.project.forms ?? [], reports: opened.project.reports ?? [] };
      attachMetadataForOpen(opened.database, imported);
      await saveStoredDatabase(opened.database, imported);
      databaseList = await listDatabases();
      setOpenProject(id, opened.database, imported);
      view = 'tables';
      message = `${file.name} imported as a SQLite database.`;
    } catch (error) { storageError = error instanceof Error ? error.message : 'This SQLite file could not be imported.'; }
  }

  function formatType(type: FieldType): string {
    return ({ 'short-text': 'Text', 'long-text': 'Long text', integer: 'Integer', decimal: 'Decimal', number: 'Number', currency: 'Currency', 'date-time': 'Date and time', 'yes-no': 'Boolean', 'auto-number': 'Auto number' } as Record<FieldType, string>)[type];
  }

  onMount(() => {
    void initializeWorkspace();
    const unregisterFlusher = registerBackupFlusher('database', flushAutosave);
    const onRestored = () => {
      void listDatabases().then((items) => { databaseList = items; }).catch((error: unknown) => {
        storageError = error instanceof Error ? error.message : 'Restored databases could not be listed.';
      });
    };
    window.addEventListener('nthuse-backup-restored', onRestored);
    return () => {
      window.removeEventListener('nthuse-backup-restored', onRestored);
      unregisterFlusher();
    };
  });

  onDestroy(() => {
    if (autosaveTimer !== undefined) window.clearTimeout(autosaveTimer);
    const active = database;
    if (active) {
      const snapshot = pendingSnapshot;
      void writeQueue.then(async () => {
        if (snapshot) {
          persistProjectInSqlite(active, snapshot);
          await saveStoredDatabase(active, snapshot);
        }
      }).finally(() => active.close());
    }
  });
</script>

<section class="database-workspace" aria-label="Nthuse Database workspace">
  <header class="studio-titlebar">
    <div class="studio-brand"><span class="studio-brand-mark" aria-hidden="true">N</span><span><strong>Nthuse Database Studio</strong><small>Local SQLite workspace</small></span></div>
    <label class="database-open-picker"><span>Database</span><select aria-label="Open a saved database project" value={activeProjectId} onchange={(event) => void openSavedDatabase(event.currentTarget.value)}>
      <option value="">{databaseList.length ? 'Choose a database' : 'No saved databases'}</option>
      {#each databaseList as item (item.id)}<option value={item.id}>{item.name}</option>{/each}
    </select></label>
    {#if databaseOpened}
      <div class="database-name-control"><label for="database-name">Name<input id="database-name" bind:value={databaseNameDraft} onkeydown={(event) => { if (event.key === 'Enter') renameDatabase(); }} /></label><button type="button" onclick={renameDatabase}>Rename</button></div>
      <button type="button" class="title-save" data-testid="database-manual-save" onclick={() => void manualSave()}>Save</button>
      <div class="database-save-status" role="status" aria-live="polite">
        <strong data-testid="database-manual-state" data-save-state={manualState}>
          {manualState === 'saving' ? 'Saving…' : manualState === 'saved' ? 'Saved' : manualState === 'failed' ? 'Save failed' : 'Not saved manually'}
        </strong>
        <span data-testid="database-auto-state">{automaticState === 'saving' ? 'Changes saving automatically…' : automaticState === 'current' ? 'Changes stored automatically' : 'Automatic storage failed'}</span>
        <span class="database-location">Location: This device → Nthuse → Database</span>
      </div>
    {/if}
  </header>

  {#if databaseOpened}
    <nav class="studio-ribbon-tabs" aria-label="Database ribbon">
      {#each [['file', 'File'], ['home', 'Home'], ['create', 'Create'], ['external-data', 'External Data'], ['database-tools', 'Database Tools']] as [key, label]}
        <button type="button" class:file-tab={key === 'file'} class:active={ribbonTab === key} aria-pressed={ribbonTab === key} onclick={() => ribbonTab = key as RibbonTab}>{label}</button>
      {/each}
    </nav>
    <div class="studio-ribbon" role="toolbar" aria-label={`${ribbonTab} commands`}>
      {#if ribbonTab === 'file'}
        <div class="ribbon-group"><button type="button" onclick={() => void createDatabase('')}>New database</button><button type="button" onclick={() => void createDatabase('BGCSE Practice Library', true)}>Open learning example</button></div>
        <div class="ribbon-group"><label class="ribbon-file-command">Import SQLite<input aria-label="Import SQLite database" type="file" accept=".sqlite,.sqlite3,.db,application/vnd.sqlite3,application/x-sqlite3" onchange={importDatabase} /></label><button type="button" onclick={() => void exportDatabase()} disabled={!database}>Export .sqlite</button></div>
        <div class="ribbon-group"><button type="button" data-testid="database-manual-save-file" onclick={() => void manualSave()} disabled={!database}>Save database</button><button type="button" class="ribbon-danger" onclick={() => void closeCurrentDatabase()} disabled={!database}>Close database</button></div>
      {:else if ribbonTab === 'home'}
        <div class="ribbon-group"><strong>Records</strong><button type="button" class="ribbon-emphasis" onclick={() => { view = 'tables'; tableMode = 'datasheet'; openRecordForm(); }} disabled={!selectedTable}>New record</button><button type="button" onclick={focusRecordSearch} disabled={!selectedTable}>Find</button><button type="button" onclick={exportTableCsv} disabled={!selectedTable}>Export table CSV</button></div>
        <div class="ribbon-group"><strong>Views</strong><button type="button" class:ribbon-selected={view === 'tables' && tableMode === 'datasheet'} onclick={() => { if (selectedTable) { view = 'tables'; tableMode = 'datasheet'; registerStudioTab('tables', selectedTable.id); } }}>Datasheet View</button><button type="button" class:ribbon-selected={view === 'tables' && tableMode === 'design'} onclick={() => { if (selectedTable) { view = 'tables'; tableMode = 'design'; registerStudioTab('tables', selectedTable.id); } }}>Design View</button></div>
      {:else if ribbonTab === 'create'}
        <div class="ribbon-group"><strong>Database objects</strong><button type="button" onclick={() => { view = 'tables'; tableMode = 'design'; registerStudioTab('tables'); document.querySelector<HTMLInputElement>('#new-table-name')?.focus(); }}>Table</button><button type="button" onclick={startNewQuery}>Query</button><button type="button" onclick={startNewForm} disabled={!tables.length}>Form</button><button type="button" onclick={startNewReport} disabled={!tables.length}>Report</button></div>
      {:else if ribbonTab === 'external-data'}
        <div class="ribbon-group"><strong>Import</strong><label class="ribbon-file-command">CSV table<input aria-label="Import CSV file" type="file" accept=".csv,text/csv" onchange={importCsvTable} /></label><label class="ribbon-file-command">SQLite database<input aria-label="Import SQLite database" type="file" accept=".sqlite,.sqlite3,.db,application/vnd.sqlite3,application/x-sqlite3" onchange={importDatabase} /></label><a class="ribbon-command-link" href="/samples/countries.csv" download>Sample countries CSV</a></div>
        <div class="ribbon-group"><strong>Export</strong><button type="button" onclick={exportTableCsv} disabled={!selectedTable}>Current table CSV</button><button type="button" onclick={() => void exportDatabase()} disabled={!database}>Database .sqlite</button></div>
      {:else}
        <div class="ribbon-group"><strong>Tools</strong><button type="button" onclick={() => openStudioObject('relationships')}>Relationships</button><button type="button" onclick={startNewQuery}>SQL and queries</button><button type="button" onclick={() => void manualSave()} disabled={!database}>Save database</button></div>
        <div class="ribbon-help">Database files and designs are stored locally in this browser on this device.</div>
      {/if}
    </div>
  {/if}

  <main class="database-main">
    {#if !workspaceReady}
      <div class="workspace-loading" role="status">Opening your local database…</div>
    {:else if !databaseOpened}
      <section class="database-closed tool-panel">
        <p class="dialog-eyebrow">Nthuse Database</p>
        <h1>Open a database or start a new one</h1>
        <p>Your SQLite databases are stored in this browser on this device. The optional learning example is available from File.</p>
        <div class="closed-actions">
          <button type="button" class="primary-button" onclick={() => void createDatabase('')}>Create a blank database</button>
          <button type="button" onclick={() => void createDatabase('BGCSE Practice Library', true)}>Create the BGCSE learning example</button>
        </div>
        {#if databaseList.length}
          <div class="saved-database-list"><h2>Saved databases</h2>{#each databaseList as item (item.id)}<button type="button" onclick={() => void openSavedDatabase(item.id)}><strong>{item.name}</strong><span>Open database →</span></button>{/each}</div>
        {/if}
      </section>
    {:else}
      {#if storageError}<div class="database-error" role="alert">{storageError}</div>{/if}
      {#if message}<div class="database-message" role="status">{message}</div>{/if}

      <div class="studio-frame">
        <aside class="table-sidebar object-navigation" aria-label="All Nthuse objects">
          <div class="object-pane-heading"><div><span>DATABASE</span><h2>All Nthuse Objects</h2></div><span class="object-count">{tables.length + project.savedQueries.length + project.forms.length + project.reports.length}</span></div>
          <label class="object-search">Search objects<input aria-label="Search database objects" bind:value={objectSearch} placeholder="Search..." /></label>
          <div class="object-groups">
            <section class="object-group">
              <button type="button" class="object-group-title" aria-label="Tables" onclick={() => openStudioObject('tables', selectedTableId || tables[0]?.id)}>Tables <span>{tables.length}</span></button>
              {#each tables.filter((item) => !objectSearch.trim() || item.name.toLocaleLowerCase().includes(objectSearch.trim().toLocaleLowerCase())) as tableItem (tableItem.id)}
                <button type="button" class="object-item" class:selected={selectedTable?.id === tableItem.id && view === 'tables'} data-object-kind="table" onclick={() => openStudioObject('tables', tableItem.id)}>
                  <span class="object-icon" aria-hidden="true">▦</span><span class="object-label">{tableItem.name}</span><small>{tableItem.records.length}</small>
                </button>
              {/each}
              <form class="new-table-form" onsubmit={(event) => { event.preventDefault(); createNewTable(); }}>
                <label for="new-table-name">New table name</label><input id="new-table-name" placeholder="e.g. Teachers" bind:value={newTableName} />
                <button type="submit">Create table</button>
              </form>
            </section>
            <section class="object-group">
              <button type="button" class="object-group-title" aria-label="Queries" onclick={() => openStudioObject('queries')}>Queries <span>{project.savedQueries.length}</span></button>
              {#each project.savedQueries.filter((item) => !objectSearch.trim() || item.name.toLocaleLowerCase().includes(objectSearch.trim().toLocaleLowerCase())) as query (query.id)}
                <button type="button" class="object-item" class:selected={selectedSavedQueryId === query.id && view === 'queries'} data-object-kind="query" onclick={() => openStudioObject('queries', query.id)}><span class="object-icon" aria-hidden="true">⌕</span><span class="object-label">{query.name}</span></button>
              {/each}
            </section>
            <section class="object-group">
              <button type="button" class="object-group-title" aria-label="Forms" onclick={() => openStudioObject('forms', project.forms[0]?.id)}>Forms <span>{project.forms.length}</span></button>
              {#each project.forms.filter((item) => !objectSearch.trim() || item.name.toLocaleLowerCase().includes(objectSearch.trim().toLocaleLowerCase())) as form (form.id)}
                <button type="button" class="object-item" class:selected={selectedFormId === form.id && view === 'forms'} data-object-kind="form" onclick={() => openStudioObject('forms', form.id)}><span class="object-icon" aria-hidden="true">▤</span><span class="object-label">{form.name}</span></button>
              {/each}
            </section>
            <section class="object-group">
              <button type="button" class="object-group-title" aria-label="Reports" onclick={() => openStudioObject('reports', project.reports[0]?.id)}>Reports <span>{project.reports.length}</span></button>
              {#each project.reports.filter((item) => !objectSearch.trim() || item.name.toLocaleLowerCase().includes(objectSearch.trim().toLocaleLowerCase())) as report (report.id)}
                <button type="button" class="object-item" class:selected={selectedReportId === report.id && view === 'reports'} data-object-kind="report" onclick={() => openStudioObject('reports', report.id)}><span class="object-icon" aria-hidden="true">▧</span><span class="object-label">{report.name}</span></button>
              {/each}
            </section>
            <button type="button" class="object-group-title relationship-nav" aria-label="Relationships" onclick={() => openStudioObject('relationships')}>Relationships <span>{project.relationships.length}</span></button>
          </div>
          <div class="object-pane-footer"><span class="storage-dot" aria-hidden="true"></span><span>{automaticState === 'failed' ? 'Local save needs attention' : 'Saved on this device'}</span></div>
        </aside>

        <div class="studio-content">
          <nav class="studio-open-tabs" aria-label="Open database objects">
            {#each studioTabs as studioTab (studioTab.key)}
              <div class="studio-tab" class:active={activeStudioTabKey === studioTab.key}>
                <button type="button" class="studio-tab-open" aria-current={activeStudioTabKey === studioTab.key ? 'page' : undefined} onclick={() => activateStudioTab(studioTab)}>{studioTab.label}</button>
                <button type="button" class="studio-tab-close" aria-label={`Close ${studioTab.label}`} onclick={() => closeStudioTab(studioTab.key)}>×</button>
              </div>
            {/each}
            <button type="button" class="studio-tab-new" aria-label="Open a new query tab" onclick={startNewQuery}>+</button>
          </nav>
          <div class="studio-document-stage">

      {#if view === 'tables'}
        <div class="table-work-area">
            {#if selectedTable}
              <div class="table-heading">
                {#if tableMode === 'design'}
                  <label class="table-name-input"><span class="visually-hidden">Table name</span><input aria-label="Table name" value={selectedTable.name} onchange={updateTableName} /></label>
                {:else}
                  <div class="table-title-block"><h1>{selectedTable.name}</h1><span>{selectedTable.fields.length} fields · {selectedTable.records.length} records</span></div>
                {/if}
                <button type="button" class="danger-button" onclick={() => deleteRequest = { kind: 'table', tableId: selectedTable.id, itemId: selectedTable.id, label: selectedTable.name }}>Delete table</button>
              </div>

              {#if tableMode === 'design'}
              <section class="field-section" aria-labelledby="fields-heading">
                <div class="section-heading"><div><h2 id="fields-heading">Table design</h2><p>Define data types, keys, required values, defaults, uniqueness and numeric validation.</p></div></div>
                <div class="table-scroll"><table class="field-table"><thead><tr><th>Field name</th><th>Data type</th><th>Primary key</th><th>Required</th><th>Unique</th><th>Default / rule</th><th>Action</th></tr></thead>
                  <tbody>{#each selectedTable.fields as fieldItem (fieldItem.id)}
                    <tr>
                      <td><input class="field-name-edit" aria-label={`Rename ${fieldItem.name}`} value={fieldItem.name} onchange={(event) => updateFieldName(fieldItem, event)} /></td>
                      <td>{formatType(fieldItem.type)}</td>
                      <td>{#if fieldItem.primaryKey}<span class="key-chip">Primary key</span>{:else}<button type="button" class="text-button" onclick={() => { try { updateProject((current) => setPrimaryKey(current, selectedTable.id, fieldItem.id)); } catch (error) { storageError = error instanceof Error ? error.message : 'Could not set primary key.'; } }}>Set key</button>{/if}</td>
                      <td>{fieldItem.required ? 'Yes' : 'No'}</td>
                      <td>{fieldItem.unique ? 'Yes' : 'No'}</td>
                      <td>{fieldItem.defaultValue == null ? '—' : displayValue(fieldItem.defaultValue)}{#if fieldItem.minValue != null || fieldItem.maxValue != null}<small class="rule-summary">{fieldItem.minValue ?? '−∞'} to {fieldItem.maxValue ?? '∞'}</small>{/if}</td>
                      <td><button type="button" class="text-button danger-text" onclick={() => deleteRequest = { kind: 'field', tableId: selectedTable.id, itemId: fieldItem.id, label: fieldItem.name }}>Remove</button></td>
                    </tr>
                  {/each}</tbody></table></div>
                <form class="add-field-form" onsubmit={(event) => { event.preventDefault(); addNewField(); }}>
                  <label>Field name<input aria-label="New field name" bind:value={newFieldName} placeholder="e.g. DateOfBirth" /></label>
                  <label>Data type<select aria-label="New field data type" bind:value={newFieldType}>{#each FIELD_TYPES as type}<option value={type}>{formatType(type)}</option>{/each}</select></label>
                  <label>Default value<input aria-label="Default value" bind:value={newFieldDefault} placeholder="Optional" /></label>
                  <label>Minimum<input aria-label="Minimum value" type="number" step="any" bind:value={newFieldMin} /></label>
                  <label>Maximum<input aria-label="Maximum value" type="number" step="any" bind:value={newFieldMax} /></label>
                  <label class="check-label"><input type="checkbox" bind:checked={newFieldRequired} /> Required</label>
                  <label class="check-label"><input type="checkbox" bind:checked={newFieldUnique} /> Unique</label>
                  <button type="submit">Add field</button>
                </form>
              </section>

              {:else}
              <section class="records-section" aria-labelledby="records-heading">
                <div class="section-heading"><div><h2 id="records-heading">Datasheet View</h2><p>Work with the records in this SQLite table. Open a row to add or edit values.</p></div><button type="button" class="primary-button" onclick={() => openRecordForm()}>Add record</button></div>
                <div class="record-tools"><label>Search records<input aria-label="Search records" bind:value={recordSearch} placeholder="Search any field" /></label><label>Sort by<select aria-label="Sort records" bind:value={recordSortField}><option value="">Default order</option>{#each selectedTable.fields as fieldItem}<option value={fieldItem.id}>{fieldItem.name}</option>{/each}</select></label><label>Order<select bind:value={recordSortDirection}><option value="ascending">Ascending</option><option value="descending">Descending</option></select></label></div>
                <div class="table-scroll"><table class="record-table"><thead><tr><th class="row-number-header">#</th>{#each selectedTable.fields as fieldItem}<th>{fieldItem.name}{#if fieldItem.primaryKey}<span aria-label="primary key"> 🔑</span>{/if}</th>{/each}<th>Actions</th></tr></thead>
                  <tbody>{#each visibleRecords as row (row.id)}
                    <tr><td class="row-number-cell">{visibleRecords.indexOf(row) + 1}</td>{#each selectedTable.fields as fieldItem}<td>{displayValue(row.values[fieldItem.id])}</td>{/each}
                      <td class="row-actions"><button type="button" class="text-button" onclick={() => openRecordForm(row)}>Edit</button><button type="button" class="text-button danger-text" onclick={() => deleteRequest = { kind: 'record', tableId: selectedTable.id, itemId: row.id, label: 'Record' }}>Delete</button></td>
                    </tr>
                  {:else}<tr><td colspan={selectedTable.fields.length + 2} class="empty-cell">No records match. Add a record or change the search.</td></tr>{/each}</tbody></table></div>
                <div class="datasheet-footer"><span>{visibleRecords.length} of {selectedTable.records.length} records</span><span>SQLite datasheet</span></div>
              </section>
              {/if}
            {:else}
              <div class="empty-workspace"><h2>Start a database</h2><p>Create your first table, then add fields and records.</p></div>
            {/if}
          </div>
      {:else if view === 'relationships'}
        <section class="tool-panel">
          <div class="section-heading"><div><h2>Relationships and keys</h2><p>Connect a foreign-key field to a primary or unique key. SQLite checks new records and blocks deleting a record that is still referenced.</p></div></div>
          <form class="relationship-form" onsubmit={(event) => { event.preventDefault(); addRelationship(); }}>
            <label>Table containing the foreign key<select bind:value={relationSourceId} onchange={() => relationSourceFieldId = ''}>{#each tables as item}<option value={item.id}>{item.name}</option>{/each}</select></label>
            <label>Foreign-key field<select bind:value={relationSourceFieldId}><option value="">Choose a field</option>{#each tables.find((item) => item.id === relationSourceId)?.fields ?? [] as fieldItem}<option value={fieldItem.id}>{fieldItem.name}</option>{/each}</select></label>
            <label>Referenced table<select bind:value={relationTargetId} onchange={() => relationTargetFieldId = ''}>{#each tables.filter((item) => item.id !== relationSourceId) as item}<option value={item.id}>{item.name}</option>{/each}</select></label>
            <label>Referenced key<select bind:value={relationTargetFieldId}><option value="">Choose a primary/unique field</option>{#each tables.find((item) => item.id === relationTargetId)?.fields.filter((fieldItem) => fieldItem.primaryKey || fieldItem.unique) ?? [] as fieldItem}<option value={fieldItem.id}>{fieldItem.name}</option>{/each}</select></label>
            <label>Cardinality<select bind:value={relationCardinality}><option value="one-to-many">One-to-many</option><option value="one-to-one">One-to-one</option></select></label>
            <button type="submit" class="primary-button">Create relationship</button>
          </form>
          <div class="erd-canvas" aria-label="Relationship diagram">
            {#each project.relationships as relation (relation.id)}
              {@const source = tables.find((item) => item.id === relation.sourceTableId)}
              {@const target = tables.find((item) => item.id === relation.targetTableId)}
              <article class="erd-relation">
                <div class="erd-table"><strong>{target?.name}</strong><span>🔑 {fieldValue(target!, relation.targetFieldId)?.name}</span></div>
                <span class="erd-connector" aria-label={relation.cardinality}>1 ───── {relation.cardinality === 'one-to-one' ? '1' : '∞'} →</span>
                <div class="erd-table"><strong>{source?.name}</strong><span>🔗 {fieldValue(source!, relation.sourceFieldId)?.name}</span></div>
                <small>{relation.cardinality.replaceAll('-', ' ')} · foreign key enforced by SQLite</small>
                <button type="button" class="text-button danger-text" onclick={() => updateProject((current) => ({ ...current, relationships: current.relationships.filter((item) => item.id !== relation.id) }))}>Remove</button>
              </article>
            {:else}<p class="empty-copy">No relationships yet. Connect a foreign key to a primary key to link records.</p>{/each}
          </div>
        </section>
      {:else if view === 'queries'}
        <section class="tool-panel query-tool">
          <div class="section-heading"><div><h2>Visual query builder and SQL</h2><p>Choose tables, fields, filters, joins, sorting or an aggregate. The preview is generated and run by SQLite.</p></div></div>
          {#if project.savedQueries.length}<label class="query-table-picker">Open saved query<select aria-label="Open saved query" value={selectedSavedQueryId} onchange={(event) => void openSavedQuery(event.currentTarget.value)}><option value="">Build a new query</option>{#each project.savedQueries as saved}<option value={saved.id}>{saved.name}</option>{/each}</select></label>{/if}
          {#if selectedQueryTable}
            <div class="query-controls">
              <label>Starting table<select aria-label="Query starting table" value={selectedQueryTable.id} onchange={(event) => selectQueryTable(event.currentTarget.value)}>{#each tables as item}<option value={item.id}>{item.name}</option>{/each}</select></label>
              <label>Aggregate<select bind:value={queryAggregate}><option value="none">No aggregate</option><option value="count">COUNT records</option><option value="sum">SUM a field</option><option value="avg">AVG a field</option></select></label>
              {#if queryAggregate === 'sum' || queryAggregate === 'avg'}<label>Numeric field<select bind:value={queryAggregateFieldId}><option value="">Choose a field</option>{#each selectedQueryTable.fields.filter((field) => ['integer','decimal','number','currency','auto-number'].includes(field.type)) as field}<option value={field.id}>{field.name}</option>{/each}</select></label>{/if}
            </div>
            {#if project.relationships.length}
              <fieldset class="field-picker"><legend>Join related tables</legend>{#each project.relationships as relation}
                {@const source = tables.find((item) => item.id === relation.sourceTableId)}{@const target = tables.find((item) => item.id === relation.targetTableId)}
                <label><input type="checkbox" checked={queryRelationshipIds.includes(relation.id)} onchange={() => toggleId(queryRelationshipIds, relation.id, (next) => queryRelationshipIds = next)} />{target?.name}.{fieldValue(target!, relation.targetFieldId)?.name} → {source?.name}.{fieldValue(source!, relation.sourceFieldId)?.name}</label>
              {/each}</fieldset>
            {/if}
            <fieldset class="field-picker"><legend>Fields to show</legend>{#each queryFieldOptions as option}
              <label><input type="checkbox" checked={querySelectedFields.length ? querySelectedFields.some((item) => item.tableId === option.tableId && item.fieldId === option.fieldId) : option.tableId === selectedQueryTable.id} onchange={() => {
                const initial = querySelectedFields.length ? querySelectedFields : selectedQueryTable!.fields.map((field) => ({ tableId: selectedQueryTable!.id, fieldId: field.id }));
                const key = `${option.tableId}:${option.fieldId}`;
                const next = initial.some((item) => `${item.tableId}:${item.fieldId}` === key)
                  ? initial.filter((item) => `${item.tableId}:${item.fieldId}` !== key)
                  : [...initial, { tableId: option.tableId, fieldId: option.fieldId }];
                querySelectedFields = next;
              }} />{option.label}</label>
            {/each}</fieldset>
            <div class="query-criteria">
              <h3>Criteria</h3>
              {#each queryCriteria as criterion, index}
                <div class="criterion-row">
                  <label>Field<select value={`${criterion.tableId ?? selectedQueryTable.id}:${criterion.fieldId}`} onchange={(event) => {
                    const [tableId, fieldId] = event.currentTarget.value.split(':');
                    queryCriteria = queryCriteria.map((item, i) => i === index ? { ...item, tableId, fieldId } : item);
                  }}><option value={`${selectedQueryTable.id}:`}>Choose a field</option>{#each queryFieldOptions as option}<option value={`${option.tableId}:${option.fieldId}`}>{option.label}</option>{/each}</select></label>
                  <label>Condition<select value={criterion.operator} onchange={(event) => queryCriteria = queryCriteria.map((item, i) => i === index ? { ...item, operator: event.currentTarget.value as QueryCriterion['operator'] } : item)}>{#each [['equals','equals'], ['not-equal','does not equal'], ['contains','contains'], ['greater-than','greater than'], ['less-than','less than'], ['is-empty','is empty']] as [op,label]}<option value={op}>{label}</option>{/each}</select></label>
                  {#if criterion.operator !== 'is-empty'}<label>Value<input value={criterion.value} oninput={(event) => queryCriteria = queryCriteria.map((item, i) => i === index ? { ...item, value: event.currentTarget.value } : item)} /></label>{/if}
                  {#if queryCriteria.length > 1}<button type="button" class="text-button danger-text" aria-label="Remove criterion" onclick={() => queryCriteria = queryCriteria.filter((_, i) => i !== index)}>Remove</button>{/if}
                </div>
              {/each}
              <div class="criterion-actions"><button type="button" onclick={() => queryCriteria = [...queryCriteria, { fieldId: '', operator: 'equals', value: '', tableId: selectedQueryTable!.id }]}>Add condition</button><label>Combine<select bind:value={queryJoin}><option value="and">All conditions · AND</option><option value="or">Any condition · OR</option></select></label></div>
            </div>
            <div class="query-sort"><label>Sort by<select bind:value={querySortFieldId}><option value="">No sort</option>{#each selectedQueryTable.fields as field}<option value={field.id}>{field.name}</option>{/each}</select></label><label>Order<select bind:value={querySortDirection}><option value="ascending">Ascending</option><option value="descending">Descending</option></select></label></div>
            <div class="query-actions"><button type="button" class="primary-button" onclick={() => void runVisualQuery()} disabled={queryBusy}>{queryBusy ? 'Running…' : 'Run query'}</button><label>Save query as<input aria-label="Save query as" bind:value={querySaveName} placeholder="e.g. Form 4 enrolments" /></label><button type="button" onclick={saveQuery}>Save query</button></div>
            <label class="sql-editor-label">Generated SQL learning area <textarea aria-label="SQL query" rows="5" bind:value={querySql} spellcheck="false"></textarea></label>
            <p class="sql-readonly-note">The editor runs read-only SELECT, WITH and EXPLAIN statements. Table changes belong in Table design; saved queries stay with this database.</p>
            <button type="button" onclick={() => void runSqlEditor()} disabled={queryBusy}>Run SQL</button>
            <p class="result-count" data-testid="query-result-count">{queryResult.rows.length} matching records</p>
            <div class="table-scroll"><table class="record-table"><thead><tr>{#each queryResult.columns as column}<th>{column}</th>{/each}</tr></thead><tbody>
              {#each queryResult.rows as row}<tr>{#each row as value}<td>{displayValue(value)}</td>{/each}</tr>{:else}<tr><td class="empty-cell" colspan={Math.max(1, queryResult.columns.length)}>Run a query to see its SQLite results.</td></tr>{/each}
            </tbody></table></div>
          {:else}<p class="empty-copy">Create a table before building a query.</p>{/if}
          <aside class="learning-exercise"><strong>Try this</strong><span>Join Enrolments to Students and Courses. Then add a filter for Computer Studies and sort by EnrolledOn.</span><span>Try COUNT, SUM or AVG with a numeric field and inspect the generated SQL.</span></aside>
        </section>
      {:else if view === 'forms'}
        <section class="tool-panel form-tool">
          <div class="section-heading"><div><h2>Form designer and data entry</h2><p>Build a form from a table or saved single-table query, choose controls and labels, then use it to write records to SQLite.</p></div><button type="button" class="primary-button" onclick={() => startFormDesigner()}>Design a form</button></div>
          {#if project.forms.length}<label class="query-table-picker">Open saved form<select aria-label="Open saved form" value={activeForm?.id ?? ''} onchange={(event) => selectForm(event.currentTarget.value)}>{#each project.forms as form}<option value={form.id}>{form.name}</option>{/each}</select></label>{/if}
          {#if designingForm}
            <section class="form-designer" aria-label="Visual form designer">
              <div class="form-designer-head"><h3>Design the form</h3><button type="button" onclick={() => designingForm = false}>Cancel</button></div>
              <div class="form-designer-fields">
                <label>Form name<input aria-label="Form name" bind:value={formDraftName} /></label>
                <label>Heading<input aria-label="Form heading" bind:value={formDraftHeading} /></label>
                <label>Source query<select aria-label="Form source query" value={formDraftQueryId} onchange={(event) => event.currentTarget.value ? setFormQuery(event.currentTarget.value) : setFormTable(formDraftTableId)}><option value="">Use all table records</option>{#each formSourceQueries as query}<option value={query.id}>{query.name}</option>{/each}</select></label>
                <label>Table<select aria-label="Form table" bind:value={formDraftTableId} onchange={(event) => setFormTable(event.currentTarget.value)}>{#each tables as table}<option value={table.id}>{table.name}</option>{/each}</select></label>
                <label>Button text<input aria-label="Submit button label" bind:value={formDraftSubmitLabel} /></label>
              </div>
              <div class="table-scroll"><table class="field-table"><thead><tr><th>Show</th><th>Field</th><th>Label</th><th>Control</th><th>Required</th></tr></thead><tbody>
                {#each formDraftFields as formField, index}
                  {@const fieldItem = tables.find((item) => item.id === formDraftTableId)?.fields.find((item) => item.id === formField.fieldId)}
                  {#if fieldItem}<tr>
                    <td><input type="checkbox" aria-label={`Show ${fieldItem.name}`} checked={formField.visible} onchange={(event) => formDraftFields = formDraftFields.map((item, i) => i === index ? { ...item, visible: event.currentTarget.checked } : item)} /></td>
                    <td>{fieldItem.name}</td>
                    <td><input aria-label={`Label for ${fieldItem.name}`} value={formField.label} oninput={(event) => formDraftFields = formDraftFields.map((item, i) => i === index ? { ...item, label: event.currentTarget.value } : item)} /></td>
                    <td><select aria-label={`Control for ${fieldItem.name}`} value={formField.control} onchange={(event) => formDraftFields = formDraftFields.map((item, i) => i === index ? { ...item, control: event.currentTarget.value as FormControl } : item)}>{#each [['text','Text field'],['textarea','Long text'],['number','Number'],['date','Date/time'],['checkbox','Checkbox'],['select','Selection list']] as [value,label]}<option value={value}>{label}</option>{/each}</select></td>
                    <td><input type="checkbox" aria-label={`Require ${fieldItem.name}`} checked={formField.required} onchange={(event) => formDraftFields = formDraftFields.map((item, i) => i === index ? { ...item, required: event.currentTarget.checked } : item)} /></td>
                  </tr>{/if}
                {/each}
              </tbody></table></div>
              <button type="button" class="primary-button" onclick={saveFormDesign}>Save form design</button>
            </section>
          {:else if activeForm && selectedTable}
            {@const formTable = tables.find((item) => item.id === activeForm.tableId)}
            {#if formTable}
              <div class="form-record-picker"><label>Table<select value={formTable.id} onchange={(event) => { selectedTableId = event.currentTarget.value; }}><option value={formTable.id}>{formTable.name}</option></select></label><label>Open record<select aria-label="Open form record" value={editingRecordId} onchange={(event) => setFormRecord(event.currentTarget.value)}><option value="">New record</option>{#each getFormRecords(activeForm, formTable) as row}<option value={row.id}>{formTable.fields.map((item) => displayValue(row.values[item.id])).filter(Boolean).slice(0, 2).join(' · ') || 'Record'}</option>{/each}</select></label><button type="button" onclick={() => { selectedTableId = formTable.id; openRecordForm(); }}>New record</button><button type="button" onclick={() => startFormDesigner(activeForm)}>Edit design</button></div>
              <form class="record-form designed-record-form" onsubmit={saveRecord}>
                <h3>{activeForm.heading || activeForm.name}</h3>
                {#each activeForm.fields.filter((item) => item.visible) as formField (formField.fieldId)}
                  {@const fieldItem = formTable.fields.find((item) => item.id === formField.fieldId)}
                  {#if fieldItem && fieldItem.type === 'auto-number'}<p class="auto-number-hint"><strong>{formField.label}</strong> is assigned automatically.</p>
                  {:else if fieldItem && (formField.control === 'checkbox' || fieldItem.type === 'yes-no')}<label class="check-label record-check"><input type="checkbox" checked={Boolean(recordDraft[fieldItem.id])} onchange={(event) => recordDraft[fieldItem.id] = event.currentTarget.checked} />{formField.label}{formField.required || fieldItem.required ? ' *' : ''}</label>
                  {:else if fieldItem && formField.control === 'textarea'}<label>{formField.label}{formField.required || fieldItem.required ? ' *' : ''}<textarea aria-label={formField.label} rows="4" value={String(recordDraft[fieldItem.id] ?? '')} oninput={(event) => recordDraft[fieldItem.id] = event.currentTarget.value}></textarea></label>
                  {:else if fieldItem && formField.control === 'select'}<label>{formField.label}{formField.required || fieldItem.required ? ' *' : ''}<select aria-label={formField.label} value={String(recordDraft[fieldItem.id] ?? '')} onchange={(event) => recordDraft[fieldItem.id] = event.currentTarget.value}><option value="">Choose a value</option>{#each getFormOptions(fieldItem) as option}<option value={option.value}>{option.label}</option>{/each}</select></label>
                  {:else if fieldItem}<label>{formField.label}{formField.required || fieldItem.required ? ' *' : ''}<input aria-label={formField.label} type={formField.control === 'number' || ['integer','decimal','number','currency'].includes(fieldItem.type) ? 'number' : formField.control === 'date' || fieldItem.type === 'date-time' ? 'datetime-local' : 'text'} step={fieldItem.type === 'integer' ? '1' : 'any'} value={String(recordDraft[fieldItem.id] ?? '')} oninput={(event) => recordDraft[fieldItem.id] = event.currentTarget.value} /></label>{/if}
                {/each}
                <button type="submit" class="primary-button">{activeForm.submitLabel || 'Save record'}</button>
              </form>
            {/if}
          {:else}<p class="empty-copy">Design your first form to enter records through labelled controls.</p>{/if}
          <aside class="learning-exercise"><strong>Form exercise</strong><span>Design a Students form with a required name and a selection control for Class. Add one student through the form and check that it appears in the Students table.</span></aside>
        </section>
      {:else}
        <section class="tool-panel report-tool">
          <div class="section-heading"><div><h2>Report designer and preview</h2><p>Choose a table or saved query, add grouping and totals, then export a PDF or print.</p></div><div class="report-actions"><button type="button" onclick={() => void refreshReport()} disabled={reportBusy}>{reportBusy ? 'Building…' : 'Preview report'}</button><button type="button" class="primary-button" onclick={() => void exportReportPdf()} disabled={!reportReady}>Export PDF</button><button type="button" onclick={() => window.print()} disabled={!reportReady}>Print</button></div></div>
          {#if project.reports.length}<label class="query-table-picker">Open saved report<select aria-label="Open saved report" value={selectedReportId} onchange={(event) => openSavedReport(event.currentTarget.value)}><option value="">Design a new report</option>{#each project.reports as report}<option value={report.id}>{report.name}</option>{/each}</select></label>{/if}
          <div class="report-designer-fields">
            <label>Report name<input aria-label="Report name" bind:value={reportName} placeholder="e.g. Enrolments by course" /></label>
            <label>Report title<input aria-label="Report title" bind:value={reportTitle} /></label>
            <label>Source query<select aria-label="Report source query" value={reportQueryId} onchange={(event) => selectReportSource(event.currentTarget.value)}><option value="">Use a table</option>{#each project.savedQueries as query}<option value={query.id}>{query.name}</option>{/each}</select></label>
            {#if !reportQueryId}<label>Source table<select aria-label="Report source table" bind:value={reportTableId} onchange={() => { reportFieldIds = []; reportReady = false; }}>{#each tables as table}<option value={table.id}>{table.name}</option>{/each}</select></label>{/if}
          </div>
          {#if !reportQueryId && reportTable}
            <fieldset class="field-picker"><legend>Report fields</legend>{#each reportTable.fields as field}<label><input type="checkbox" checked={!reportFieldIds.length || reportFieldIds.includes(field.id)} onchange={() => toggleId(reportFieldIds.length ? reportFieldIds : reportTable!.fields.map((item) => item.id), field.id, (next) => { reportFieldIds = next; reportReady = false; })} />{field.name}</label>{/each}</fieldset>
          {/if}
          <div class="query-sort"><label>Group by<select aria-label="Group report by" bind:value={reportGroupColumn}><option value="">No grouping</option>{#each reportColumns as column}<option value={column}>{column}</option>{/each}</select></label><label>Sort by<select aria-label="Sort report by" bind:value={reportSortColumn}><option value="">Source order</option>{#each reportColumns as column}<option value={column}>{column}</option>{/each}</select></label><label>Total field<select aria-label="Report total field" bind:value={reportTotalColumn}><option value="">No total</option>{#each reportColumns as column}<option value={column}>{column}</option>{/each}</select></label></div>
          <div class="report-save-row"><button type="button" onclick={saveReport}>Save report design</button><span>{reportReady ? `${reportResult.rows.length} SQLite rows in preview` : 'Run Preview report to query the database.'}</span></div>
          {#if reportReady}
            <article class="print-report" aria-label="Report preview">
              <h3>{reportTitle || 'Database report'}</h3><p>{reportResult.rows.length} records · {project.name} · {new Date().toLocaleDateString()}</p>
              {#each reportGroups as [groupName, rows]}<section class="report-group">
                {#if reportGroupColumn}<h4>{reportGroupColumn}: {groupName}</h4>{/if}
                <div class="table-scroll"><table class="record-table"><thead><tr>{#each reportResult.columns as column}<th>{column}</th>{/each}</tr></thead><tbody>{#each rows as row}<tr>{#each row as value}<td>{displayValue(value)}</td>{/each}</tr>{/each}</tbody></table></div>
                {#if reportTotalColumn}<p class="report-total">Group total · {reportTotalColumn}: {rows.reduce((sum, row) => sum + (Number(row[reportResult.columns.indexOf(reportTotalColumn)]) || 0), 0)}</p>{/if}
              </section>{/each}
            </article>
          {/if}
          <aside class="learning-exercise"><strong>Report exercise</strong><span>Build a course enrolment report from the saved join query, group by course name and count or total records. Export the finished report as PDF.</span></aside>
        </section>
      {/if}
      <section class="learning-glossary" aria-label="Database concepts">
        <details><summary>Database concepts and exercises</summary>
          <dl><dt>Table</dt><dd>A set of records about one subject, such as Students.</dd><dt>Field</dt><dd>A named property in each record, such as StudentName.</dd><dt>Record</dt><dd>One row containing values for one student, course or enrolment.</dd><dt>Primary key</dt><dd>A unique value used to identify one record.</dd><dt>Foreign key</dt><dd>A field that must match a key in another table, so relationships stay valid.</dd></dl>
          <ol><li>Create a Candidates table with an auto number key and a required name.</li><li>Create Results with a foreign key to Candidates and an integer mark with a 0–100 validation rule.</li><li>Build a join query, add a mark filter, sort the results and save the query.</li><li>Design a Candidate form, enter a record, then build and export a grouped report.</li></ol>
        </details>
      </section>
          </div>
        </div>
      </div>
    {/if}
  </main>

  {#if databaseOpened && selectedTable && view === 'tables' && Object.keys(recordDraft).length > 0}
    <dialog use:showRecordDialog class="record-dialog" aria-labelledby="record-dialog-title" oncancel={(event) => event.preventDefault()}>
      <form onsubmit={saveRecord}>
        <div class="dialog-heading"><div><p class="dialog-eyebrow">{selectedTable.name}</p><h2 id="record-dialog-title">{editingRecordId ? 'Edit record' : 'New record'}</h2></div><button type="button" class="icon-button" aria-label="Close form" onclick={() => { recordDraft = {}; editingRecordId = ''; }}>×</button></div>
        <div class="record-form dialog-form">
          {#each selectedTable.fields as fieldItem (fieldItem.id)}
            {#if fieldItem.type === 'auto-number'}<p class="auto-number-hint"><strong>{fieldItem.name}</strong> is assigned automatically{fieldItem.primaryKey ? ' as the primary key' : ''}.</p>
            {:else if fieldItem.type === 'yes-no'}<label class="check-label record-check"><input type="checkbox" checked={Boolean(recordDraft[fieldItem.id])} onchange={(event) => recordDraft[fieldItem.id] = event.currentTarget.checked} />{fieldItem.name}{fieldItem.required ? ' *' : ''}</label>
            {:else if fieldItem.type === 'long-text'}<label>{fieldItem.name}{fieldItem.required ? ' *' : ''}<textarea aria-label={fieldItem.name} rows="4" value={String(recordDraft[fieldItem.id] ?? '')} oninput={(event) => recordDraft[fieldItem.id] = event.currentTarget.value}></textarea></label>
            {:else}<label>{fieldItem.name}{fieldItem.required ? ' *' : ''}<input aria-label={fieldItem.name} type={['integer','decimal','number','currency'].includes(fieldItem.type) ? 'number' : fieldItem.type === 'date-time' ? 'datetime-local' : 'text'} step={fieldItem.type === 'integer' ? '1' : 'any'} value={String(recordDraft[fieldItem.id] ?? '')} oninput={(event) => recordDraft[fieldItem.id] = event.currentTarget.value} /></label>{/if}
          {/each}
        </div>
        <div class="dialog-actions"><button type="button" onclick={() => { recordDraft = {}; editingRecordId = ''; }}>Cancel</button><button type="submit" class="primary-button">{editingRecordId ? 'Update record' : 'Add record'}</button></div>
      </form>
    </dialog>
  {/if}

  {#if deleteRequest}
    <dialog open class="confirm-dialog" aria-labelledby="confirm-delete-title">
      <div><h2 id="confirm-delete-title">Delete {deleteRequest.label}?</h2><p>This will remove it from this SQLite database. Deleting a table also removes its relationship definitions.</p><div class="dialog-actions"><button type="button" onclick={() => deleteRequest = null}>Cancel</button><button type="button" class="danger-button" onclick={confirmDelete}>Delete</button></div></div>
    </dialog>
  {/if}
</section>

<style>
  .database-workspace { display:flex; flex-direction:column; width:100%; height:100%; min-height:0; overflow:auto; background:#f4f7f8; color:#243a45; font:14px/1.45 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif; }
  .database-name-control { display:flex; align-items:end; gap:7px; }
  .database-name-control label { min-width:150px; }
  .database-save-status { display:flex; min-width:240px; flex:1 1 100%; flex-direction:row; flex-wrap:wrap; gap:4px 16px; color:#526872; font-size:.72rem; }
  .database-save-status strong { color:#425c68; font-size:.8rem; }
  .database-save-status strong[data-save-state="saved"] { color:#216b43; }
  .database-save-status strong[data-save-state="failed"] { color:#a33131; }
  .database-main { flex:1; min-height:0; overflow:auto; padding:16px clamp(10px,2vw,24px) 28px; }
  .workspace-loading { display:grid; min-height:300px; place-items:center; color:#617782; }
  .database-closed { max-width:850px; margin:32px auto; padding:clamp(18px,4vw,36px); }
  .database-closed h1 { margin:0; color:#203b47; font-size:clamp(1.6rem,4vw,2.2rem); }
  .database-closed > p:not(.dialog-eyebrow) { max-width:650px; color:#627680; }
  .closed-actions { display:flex; flex-wrap:wrap; gap:8px; margin:20px 0; }
  .saved-database-list { display:grid; gap:6px; margin-top:20px; }
  .saved-database-list h2 { margin:4px 0; font-size:1rem; }
  .saved-database-list button { display:flex; justify-content:space-between; gap:12px; text-align:left; }
  .database-error,.database-message { margin:0 0 12px; padding:9px 12px; border-radius:9px; font-size:.86rem; }
  .database-error { background:#fff0ed; color:#8b2f2f; }
  .database-message { background:#edf7f0; color:#286744; }
  .table-sidebar,.table-work-area,.tool-panel { min-width:0; border:1px solid #dce4e7; border-radius:12px; background:#fff; box-shadow:0 3px 12px #253e4b08; }
  .table-sidebar { padding:12px; }
  .section-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; }
  .section-heading h2 { margin:0; color:#243f4c; font-size:1.05rem; }
  .new-table-form { display:grid; gap:6px; margin-top:14px; padding-top:12px; border-top:1px solid #e5ebee; }
  .new-table-form label,.add-field-form label,.relationship-form label,.query-table-picker,.query-sort label,.criterion-row label,.record-tools label,.form-record-picker label,.record-form > label,.query-controls label,.report-designer-fields label,.form-designer-fields label,.query-actions label { display:grid; gap:5px; color:#536974; font-size:.77rem; font-weight:650; }
  .new-table-form input,.add-field-form input,.add-field-form select,.relationship-form select,.query-table-picker select,.query-sort select,.criterion-row select,.criterion-row input,.record-tools input,.record-tools select,.form-record-picker select,.record-form input,.record-form select,.record-form textarea,.query-controls select,.query-actions input,.query-criteria select,.query-criteria input,.sql-editor-label textarea,.report-designer-fields input,.report-designer-fields select,.form-designer-fields input,.form-designer-fields select,.field-table input,.field-table select { width:100%; padding:7px 9px; border:1px solid #ccd8dd; border-radius:8px; background:#fff; color:#263d48; font:inherit; }
  .table-work-area { padding:14px; }
  .table-heading { margin:0 0 12px; }
  .table-name-input { width:min(360px,60%); }
  .table-name-input input { width:100%; padding:7px 10px; font-size:1.15rem; font-weight:750; }
  .section-heading { margin-bottom:11px; }
  .section-heading p { margin:4px 0 0; color:#6a7c85; font-size:.81rem; }
  .field-section,.records-section { margin-top:16px; padding-top:13px; border-top:1px solid #e4eaed; }
  .table-scroll { max-width:100%; overflow:auto; border:1px solid #e1e8eb; border-radius:9px; }
  table { width:100%; border-collapse:collapse; font-size:.8rem; }
  th,td { min-width:92px; padding:8px 9px; border-bottom:1px solid #e8edef; text-align:left; vertical-align:middle; }
  th { position:sticky; top:0; z-index:1; background:#f3f7f8; color:#526874; font-size:.73rem; }
  td { color:#304852; }
  tr:last-child td { border-bottom:0; }
  .field-table th:first-child,.field-table td:first-child { min-width:135px; }
  .field-name-edit { min-width:120px; }
  .rule-summary { display:block; color:#6e818a; font-size:.68rem; }
  .key-chip { display:inline-block; padding:3px 6px; border-radius:99px; background:#e8f2ee; color:#286848; font-size:.68rem; white-space:nowrap; }
  .text-button { min-height:32px!important; padding:4px 7px!important; border-color:transparent!important; background:transparent!important; color:#286b86!important; }
  .danger-text { color:#9a4141!important; }
  .danger-button { border-color:#e5caca!important; background:#fff7f6!important; color:#963e3e!important; }
  .add-field-form { display:flex; flex-wrap:wrap; align-items:end; gap:8px; margin-top:10px; padding:10px; border-radius:9px; background:#f7f9fa; }
  .add-field-form label:not(.check-label) { flex:1 1 130px; }
  .check-label { display:flex!important; grid-template-columns:auto 1fr; align-items:center; gap:6px!important; min-height:38px; color:#526872; font-size:.78rem; }
  .check-label input,.field-picker input,.field-table input[type="checkbox"] { width:18px!important; height:18px; min-height:auto!important; accent-color:#326f86; }
  .primary-button,.add-field-form > button,.new-table-form > button,.relationship-form > button { border-color:#285f76!important; background:#326f86!important; color:#fff!important; }
  .primary-button:disabled { opacity:.55; cursor:not-allowed; }
  .row-actions { white-space:nowrap; }
  .row-actions button { margin-right:2px; }
  .empty-cell,.empty-copy,.empty-workspace { color:#70818a; text-align:center; }
  .empty-cell { padding:22px; }
  .empty-workspace { display:grid; min-height:260px; place-content:center; }
  .empty-workspace h2 { margin:0; color:#3c5966; }
  .record-tools { display:grid; grid-template-columns:minmax(180px,1fr) minmax(140px,.6fr) minmax(120px,.4fr); gap:8px; margin-bottom:10px; }
  .tool-panel { padding:18px; }
  .relationship-form { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; align-items:end; max-width:920px; }
  .erd-canvas { display:grid; gap:10px; margin-top:18px; padding:14px; border:1px dashed #cbdce2; border-radius:12px; background:linear-gradient(135deg,#f8fbfc,#f2f7f8); }
  .erd-relation { display:grid; grid-template-columns:minmax(130px,1fr) minmax(100px,.8fr) minmax(130px,1fr) auto; align-items:center; gap:10px; }
  .erd-table { display:grid; gap:4px; padding:10px; border:1px solid #cddfe5; border-radius:10px; background:#fff; }
  .erd-table strong { color:#2c5e70; }
  .erd-table span,.erd-relation small { color:#71818a; font-size:.75rem; }
  .erd-connector { text-align:center; color:#39758a; font-weight:750; }
  .query-table-picker { max-width:360px; margin:10px 0; }
  .query-controls { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:9px; max-width:1000px; }
  .field-picker { display:flex; flex-wrap:wrap; gap:8px 14px; margin:12px 0; padding:10px 12px; border:1px solid #e1e8eb; border-radius:9px; }
  .field-picker legend { padding:0 5px; color:#526872; font-size:.8rem; font-weight:700; }
  .field-picker label { display:flex; align-items:center; gap:6px; color:#526872; font-size:.8rem; }
  .query-criteria { display:grid; gap:8px; margin-top:13px; }
  .query-criteria h3 { margin:0; color:#355b6b; font-size:.88rem; }
  .criterion-row,.query-sort { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; align-items:end; }
  .criterion-row > button { align-self:end; }
  .criterion-actions,.query-actions,.report-actions,.report-save-row { display:flex; flex-wrap:wrap; align-items:end; gap:8px; }
  .criterion-actions label { display:grid; grid-template-columns:auto minmax(180px,1fr); align-items:center; gap:7px; color:#526872; font-size:.76rem; }
  .query-sort { max-width:700px; margin:12px 0; }
  .query-actions { margin:14px 0; }
  .query-actions label { min-width:min(100%,220px); }
  .sql-editor-label { display:grid; gap:5px; margin:13px 0 6px; color:#536974; font-size:.8rem; font-weight:700; }
  .sql-editor-label textarea { font:13px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace; }
  .sql-readonly-note { margin:4px 0 10px; color:#71818a; font-size:.75rem; }
  .result-count { color:#5c737e; font-size:.8rem; font-weight:700; }
  .learning-exercise { display:grid; gap:4px; margin-top:18px; padding:12px; border:1px solid #dfebee; border-radius:10px; background:#f4f9fa; color:#5c727c; font-size:.8rem; }
  .learning-exercise strong { color:#315d70; }
  .form-record-picker { display:flex; flex-wrap:wrap; align-items:end; gap:9px; margin:12px 0; }
  .form-record-picker label { min-width:min(100%,240px); }
  .record-form { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:11px; max-width:850px; }
  .record-form .auto-number-hint,.record-form > h3 { grid-column:1/-1; margin:0; color:#6d7d85; font-size:.82rem; }
  .record-form > button { justify-self:start; }
  .record-check { align-self:end; }
  .form-designer { display:grid; gap:12px; margin:14px 0; padding:14px; border:1px solid #dce7ea; border-radius:12px; background:#f8fbfc; }
  .form-designer-head { display:flex; justify-content:space-between; align-items:center; }
  .form-designer-head h3 { margin:0; }
  .form-designer-fields,.report-designer-fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; }
  .report-designer-fields { grid-template-columns:repeat(3,minmax(0,1fr)); margin:10px 0; }
  .report-actions { justify-content:flex-end; }
  .report-actions button,.report-save-row button { min-height:40px; }
  .report-save-row { margin:10px 0; }
  .report-save-row span { color:#6e818a; font-size:.77rem; }
  .print-report { margin-top:15px; padding:18px; border:1px solid #dce4e7; border-radius:8px; background:#fff; }
  .print-report h3 { margin:0; color:#263f4a; }
  .print-report > p { margin:4px 0 16px; color:#72818a; font-size:.78rem; }
  .report-group { margin-top:12px; }
  .report-group h4 { margin:8px 0; color:#3f6473; }
  .report-total { color:#355b6b; font-weight:700; }
  .learning-glossary { margin-top:14px; padding:10px 14px; border:1px solid #e1e8eb; border-radius:10px; background:#fff; color:#536974; font-size:.82rem; }
  .learning-glossary summary { color:#315d70; font-weight:700; cursor:pointer; }
  .learning-glossary dl { display:grid; grid-template-columns:minmax(100px,.25fr) 1fr; gap:5px 12px; }
  .learning-glossary dt { color:#315d70; font-weight:700; }
  .learning-glossary dd { margin:0; }
  .learning-glossary li { margin:4px 0; }
  dialog { width:min(560px,calc(100vw - 24px)); max-height:calc(100dvh - 24px); overflow:auto; padding:0; border:1px solid #d1dde2; border-radius:14px; background:#fff; color:#243a45; box-shadow:0 20px 70px #152a3650; }
  dialog[open] { position:fixed; inset:50% auto auto 50%; transform:translate(-50%,-50%); }
  dialog::backdrop { background:#10232c66; }
  .record-dialog form,.confirm-dialog > div { padding:18px; }
  .dialog-heading { display:flex; justify-content:space-between; align-items:start; gap:12px; margin-bottom:15px; }
  .dialog-heading h2,.confirm-dialog h2 { margin:0; color:#203b47; font-size:1.15rem; }
  .dialog-eyebrow { margin:0 0 3px; color:#6c8089; font-size:.75rem; }
  .icon-button { width:40px; min-height:40px!important; padding:0!important; font-size:1.4rem!important; }
  .dialog-form { max-height:58dvh; overflow:auto; padding:0 2px 10px; }
  .dialog-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:14px; }
  .dialog-actions button { min-height:42px; padding:8px 13px; border:1px solid #cad7dd; border-radius:8px; background:#fff; color:#2b4c5b; font:inherit; font-weight:650; cursor:pointer; }
  .confirm-dialog p { color:#667a84; }
  .visually-hidden { position:absolute; width:1px; height:1px; padding:0; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
  @media print {
    .database-error,.database-message,.section-heading button,.query-table-picker,.field-picker,.query-criteria,.query-sort,.query-actions,.sql-editor-label,.sql-readonly-note,.report-designer-fields,.report-save-row,.learning-exercise,.learning-glossary,.database-workspace > dialog { display:none!important; }
    .database-workspace,.database-main,.tool-panel,.print-report { height:auto; overflow:visible; border:0; box-shadow:none; padding:0; background:#fff; }
    .report-tool .section-heading { display:block; }
    .report-tool .section-heading h2 { font-size:18pt; }
    .print-report { display:block; margin-top:12px; }
    .table-scroll { overflow:visible; }
    th,td { min-width:0; padding:5px; border:1px solid #cbd2d5; }
  }

  /* Nthuse Database Studio uses Nthuse's navy and teal palette with an Access-like workbench layout. */
  .database-workspace { overflow:hidden; background:#eaf0f2; color:#203746; }
  .studio-titlebar { display:flex; align-items:center; gap:12px; min-height:58px; padding:8px 16px; background:#20394d; color:#f7fbfc; }
  .studio-brand { display:flex; align-items:center; gap:9px; min-width:220px; margin-right:auto; }
  .studio-brand-mark { display:grid; width:34px; height:34px; place-items:center; border-radius:9px; background:#2c8a87; color:#fff; font-size:1.1rem; font-weight:800; }
  .studio-brand > span:last-child { display:grid; gap:1px; }
  .studio-brand strong { font-size:.95rem; letter-spacing:.01em; }
  .studio-brand small { color:#b9ccd3; font-size:.68rem; }
  .database-open-picker { display:grid; gap:3px; min-width:190px; color:#d0dce1; font-size:.66rem; font-weight:700; text-transform:uppercase; letter-spacing:.06em; }
  .database-open-picker select { width:100%; min-height:34px; padding:5px 26px 5px 9px; border:1px solid #567080; border-radius:5px; background:#2b4659; color:#fff; font:inherit; text-transform:none; letter-spacing:normal; }
  .database-name-control { display:flex; align-items:end; gap:5px; }
  .database-name-control label { display:grid; gap:3px; min-width:145px; color:#d0dce1; font-size:.66rem; font-weight:700; text-transform:uppercase; letter-spacing:.06em; }
  .database-name-control input { min-height:34px; width:150px; padding:5px 8px; border:1px solid #567080; border-radius:5px; background:#2b4659; color:#fff; font:inherit; text-transform:none; letter-spacing:normal; }
  .studio-titlebar button { min-height:34px; padding:5px 11px; border:1px solid #5c7886; border-radius:5px; background:#2b4659; color:#fff; font:inherit; font-size:.78rem; font-weight:700; cursor:pointer; }
  .studio-titlebar button:hover { background:#38566a; }
  .studio-titlebar .title-save { border-color:#56a5a0; background:#2c8a87; }
  .studio-titlebar .title-save:hover { background:#267c79; }
  .database-save-status { display:grid; flex:0 1 auto; min-width:155px; gap:2px; color:#c3d2d8; font-size:.68rem; }
  .database-save-status strong { color:#f2f7f8; font-size:.75rem; }
  .database-save-status strong[data-save-state="saved"] { color:#9fe0bb; }
  .database-save-status strong[data-save-state="failed"] { color:#ffb4a7; }
  .database-location { color:#b8cbd2; font-size:.61rem; }
  .studio-ribbon-tabs { display:flex; gap:2px; min-height:37px; padding:0 12px; background:#294356; }
  .studio-ribbon-tabs button { min-width:74px; padding:7px 13px 8px; border:0; border-radius:4px 4px 0 0; background:transparent; color:#d2dfe4; font:inherit; font-size:.78rem; font-weight:650; cursor:pointer; }
  .studio-ribbon-tabs button:hover { background:#385668; color:#fff; }
  .studio-ribbon-tabs button.active { background:#f7f9fa; color:#243e50; }
  .studio-ribbon-tabs button.file-tab { color:#f1c7c3; }
  .studio-ribbon-tabs button.file-tab.active { background:#2c8a87; color:#fff; }
  .studio-ribbon { display:flex; align-items:stretch; gap:7px; min-height:83px; padding:8px 12px 7px; overflow-x:auto; background:#f7f9fa; border-bottom:1px solid #d5dfe3; }
  .ribbon-group { display:flex; align-items:center; gap:5px; min-width:max-content; padding:0 10px 15px 3px; border-right:1px solid #dbe3e6; position:relative; }
  .ribbon-group > strong { position:absolute; bottom:0; left:3px; color:#70818a; font-size:.62rem; font-weight:650; text-transform:uppercase; letter-spacing:.06em; }
  .studio-ribbon button,.ribbon-file-command,.ribbon-command-link { display:inline-flex; align-items:center; justify-content:center; min-height:40px; padding:7px 11px; border:1px solid #d2dde1; border-radius:5px; background:#fff; color:#294756; font:inherit; font-size:.76rem; font-weight:650; text-decoration:none; white-space:nowrap; cursor:pointer; }
  .studio-ribbon button:hover,.ribbon-file-command:hover,.ribbon-command-link:hover { border-color:#78a6a8; background:#f0f7f6; }
  .studio-ribbon button:disabled { opacity:.5; cursor:not-allowed; }
  .studio-ribbon .ribbon-emphasis { border-color:#2c8a87; background:#2c8a87; color:#fff; }
  .studio-ribbon .ribbon-emphasis:hover { background:#267c79; }
  .studio-ribbon .ribbon-selected { border-color:#77aaa6; background:#e5f2f0; color:#1e6869; }
  .studio-ribbon .ribbon-danger { color:#984b48; }
  .ribbon-file-command { position:relative; overflow:hidden; }
  .ribbon-file-command input { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:pointer; }
  .ribbon-help { align-self:center; max-width:300px; color:#697d86; font-size:.75rem; }
  .database-main { display:flex; flex:1; flex-direction:column; min-height:0; overflow:hidden; padding:0; }
  .database-error,.database-message { flex:none; margin:8px 12px 0; }
  .studio-frame { display:grid; flex:1; grid-template-columns:245px minmax(0,1fr); min-height:0; overflow:hidden; }
  .object-navigation { display:flex; flex-direction:column; min-width:0; min-height:0; overflow:auto; padding:12px 9px 8px; border:0; border-right:1px solid #d6e0e3; border-radius:0; background:#f6f8f9; box-shadow:none; }
  .object-pane-heading { display:flex; align-items:center; justify-content:space-between; padding:1px 8px 10px; }
  .object-pane-heading > div > span { color:#6b8089; font-size:.59rem; font-weight:750; letter-spacing:.1em; }
  .object-pane-heading h2 { margin:2px 0 0; color:#263f4e; font-size:.9rem; }
  .object-count { display:grid; width:24px; height:24px; place-items:center; border-radius:50%; background:#e0ecee; color:#396b71; font-size:.68rem; font-weight:750; }
  .object-search { display:grid; gap:4px; padding:0 5px 10px; color:#687d86; font-size:.67rem; font-weight:700; }
  .object-search input { min-height:32px!important; padding:5px 8px!important; border-radius:5px!important; }
  .object-groups { display:grid; gap:5px; }
  .object-group { display:grid; gap:2px; padding:4px 3px 7px; border-bottom:1px solid #e1e8ea; }
  .object-group-title { display:flex; align-items:center; justify-content:space-between; width:100%; min-height:30px!important; padding:4px 7px!important; border:0!important; border-radius:4px!important; background:transparent!important; color:#4a626d!important; font-size:.7rem!important; font-weight:750!important; text-align:left; text-transform:uppercase; letter-spacing:.04em; }
  .object-group-title:hover { background:#e9f0f2!important; }
  .object-group-title span { color:#82939a; font-size:.66rem; }
  .object-item { display:flex; align-items:center; gap:7px; width:100%; min-height:31px!important; padding:4px 7px!important; border-color:transparent!important; border-radius:4px!important; background:transparent!important; color:#344f5c!important; font-size:.76rem!important; font-weight:500!important; text-align:left; }
  .object-item:hover { border-color:#d6e2e5!important; background:#edf4f5!important; }
  .object-item.selected { border-color:#b9d4d2!important; background:#e2f0ee!important; color:#205e62!important; font-weight:700!important; }
  .object-icon { display:inline-grid; width:17px; place-items:center; color:#39817f; font-size:.9rem; }
  .object-label { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .object-item small { color:#73878e; font-size:.65rem; }
  .new-table-form { gap:5px; margin-top:5px; padding:6px 5px 1px; border-top:0; }
  .new-table-form label { color:#71838b; font-size:.65rem; }
  .new-table-form input { min-height:32px!important; padding:5px 7px!important; border-radius:5px!important; }
  .new-table-form > button { min-height:32px!important; padding:5px 8px!important; border-radius:5px!important; font-size:.7rem; }
  .object-pane-footer { display:flex; align-items:center; gap:7px; margin-top:auto; padding:10px 7px 3px; color:#617b80; font-size:.68rem; }
  .storage-dot { width:7px; height:7px; border-radius:50%; background:#3d9b74; }
  .studio-content { display:flex; flex-direction:column; min-width:0; min-height:0; overflow:hidden; }
  .studio-open-tabs { display:flex; align-items:stretch; min-height:38px; overflow-x:auto; background:#e7edef; border-bottom:1px solid #d4dfe2; }
  .studio-tab { display:flex; align-items:center; flex:none; min-width:115px; max-width:220px; border-right:1px solid #d1dcdf; }
  .studio-tab.active { background:#fff; box-shadow:inset 0 2px #2c8a87; }
  .studio-tab-open { flex:1; overflow:hidden; min-height:37px!important; padding:7px 9px!important; border:0!important; border-radius:0!important; background:transparent!important; color:#4a626d!important; font-size:.74rem!important; font-weight:650!important; text-align:left; text-overflow:ellipsis; white-space:nowrap; }
  .studio-tab.active .studio-tab-open { color:#243f4c!important; }
  .studio-tab-close,.studio-tab-new { min-height:28px!important; width:27px; padding:2px!important; border:0!important; border-radius:4px!important; background:transparent!important; color:#75878e!important; font-size:1rem!important; }
  .studio-tab-close:hover,.studio-tab-new:hover { background:#e6eff0!important; color:#284c56!important; }
  .studio-tab-new { flex:none; align-self:center; margin:0 5px; font-size:1.2rem!important; }
  .studio-document-stage { flex:1; min-height:0; overflow:auto; padding:15px; background:#edf2f4; }
  .table-work-area { padding:14px; border:1px solid #d8e2e5; border-radius:7px; background:#fff; box-shadow:0 2px 8px #24404b0a; }
  .table-heading { align-items:center; margin:0 0 12px; padding:0 0 10px; border-bottom:1px solid #e4ebed; }
  .table-title-block { display:grid; gap:2px; margin-right:auto; }
  .table-title-block h1 { margin:0; color:#243f4d; font-size:1.25rem; }
  .table-title-block span { color:#778991; font-size:.7rem; }
  .table-name-input { width:min(380px,60%); }
  .table-name-input input { min-height:37px!important; padding:6px 9px!important; border-radius:5px!important; font-size:1rem; font-weight:750; }
  .table-heading .danger-button { min-height:32px!important; padding:5px 8px!important; border-radius:5px!important; font-size:.7rem; }
  .records-section,.field-section { margin-top:0; padding-top:0; border-top:0; }
  .records-section .section-heading { padding-bottom:9px; }
  .records-section .section-heading h2 { color:#2c5362; font-size:.93rem; }
  .records-section .section-heading p { color:#72858d; font-size:.72rem; }
  .records-section .section-heading button { min-height:34px!important; border-radius:5px!important; }
  .record-tools { grid-template-columns:minmax(170px,1fr) minmax(130px,.42fr) minmax(120px,.35fr); }
  .record-tools label { font-size:.68rem; }
  .record-tools input,.record-tools select { min-height:33px!important; padding:5px 8px!important; border-radius:5px!important; }
  .table-scroll { border-color:#d6e0e3; border-radius:5px; }
  table { font-size:.76rem; }
  th,td { padding:6px 8px; }
  th { background:#edf3f4; color:#4a646f; font-size:.67rem; }
  .row-number-header,.row-number-cell { min-width:36px; width:36px; text-align:center; background:#f3f6f7; color:#7c8f96; }
  .row-actions button { min-height:27px!important; padding:3px 6px!important; font-size:.68rem!important; }
  .datasheet-footer { display:flex; justify-content:space-between; gap:8px; padding:7px 4px 0; color:#70838b; font-size:.66rem; }
  .studio-document-stage > .tool-panel { border-color:#d8e2e5; border-radius:7px; box-shadow:0 2px 8px #24404b0a; }
  .studio-document-stage .primary-button,.studio-document-stage .add-field-form > button,.studio-document-stage .relationship-form > button { border-color:#267875!important; background:#2c8a87!important; }
  .studio-document-stage :is(button,input,select,textarea):focus-visible,.studio-ribbon :is(button,a,label):focus-visible,.studio-titlebar :is(button,input,select):focus-visible { outline:2px solid #2c8a87; outline-offset:2px; }
  @media(max-width:1050px) {
    .studio-brand { min-width:185px; }
    .studio-titlebar { gap:8px; padding-inline:10px; }
    .database-save-status { min-width:125px; }
    .database-name-control label { min-width:120px; }
  }
  @media(max-width:720px) {
    .database-workspace { overflow:auto; }
    .studio-titlebar { flex-wrap:wrap; min-height:0; padding:8px; }
    .studio-brand { flex:1 1 100%; min-width:0; margin:0; }
    .database-open-picker { flex:1 1 100%; min-width:0; }
    .database-name-control { flex:1 1 100%; }
    .database-name-control label { flex:1; min-width:0; }
    .database-name-control input { width:100%; }
    .database-save-status { flex:1 1 auto; min-width:0; }
    .studio-ribbon-tabs { position:sticky; top:0; z-index:3; overflow-x:auto; padding-inline:5px; }
    .studio-ribbon-tabs button { flex:none; min-height:39px; padding-inline:11px; }
    .studio-ribbon { min-height:74px; padding:7px; }
    .studio-ribbon button,.ribbon-file-command,.ribbon-command-link { min-height:43px; }
    .database-main { overflow:auto; }
    .studio-frame { display:flex; flex-direction:column; min-height:100%; overflow:visible; }
    .object-navigation { max-height:235px; min-height:0; overflow:auto; border-right:0; border-bottom:1px solid #d6e0e3; }
    .object-groups { grid-template-columns:repeat(2,minmax(0,1fr)); gap:2px 6px; }
    .object-group { min-width:0; }
    .object-pane-footer { display:none; }
    .studio-content { min-height:460px; overflow:visible; }
    .studio-document-stage { overflow:visible; padding:8px; }
    .table-work-area,.tool-panel { padding:10px 8px; }
    .record-tools,.relationship-form,.query-controls,.criterion-row,.query-sort,.record-form,.form-designer-fields,.report-designer-fields { grid-template-columns:1fr; }
    .add-field-form { align-items:stretch; }
    .add-field-form label:not(.check-label) { flex:1 1 calc(50% - 8px); }
    .add-field-form > button { flex:1 1 100%; min-height:42px; }
    .relationship-form > button { min-height:44px; }
    .record-form .auto-number-hint,.record-form > h3 { grid-column:auto; }
    .report-tool .section-heading { flex-direction:column; }
    .report-actions { width:100%; }
    .report-actions button { flex:1; }
    .print-report { padding:10px; }
    .erd-relation { grid-template-columns:1fr; }
    .erd-connector { padding:2px; }
    .learning-glossary dl { grid-template-columns:1fr; gap:2px; }
    .learning-glossary dd { margin-bottom:7px; }
    .criterion-actions { align-items:stretch; flex-direction:column; }
    .criterion-actions label { grid-template-columns:1fr; }
    .table-heading { flex-wrap:wrap; }
    .table-name-input { width:100%; }
    .object-item { min-height:39px!important; }
    .new-table-form { grid-template-columns:minmax(0,1fr) auto; align-items:end; }
    .new-table-form label { grid-column:1/-1; }
    .record-table { min-width:600px; }
    .section-heading { align-items:flex-start; }
  }
  @media print {
    .studio-titlebar,.studio-ribbon-tabs,.studio-ribbon,.object-navigation,.studio-open-tabs,.database-error,.database-message,.section-heading button,.query-table-picker,.field-picker,.query-criteria,.query-sort,.query-actions,.sql-editor-label,.sql-readonly-note,.report-designer-fields,.report-save-row,.learning-exercise,.learning-glossary,.database-workspace > dialog { display:none!important; }
    .database-workspace,.database-main,.studio-frame,.studio-content,.studio-document-stage,.tool-panel,.print-report { display:block; height:auto; min-height:0; overflow:visible; border:0; box-shadow:none; padding:0; background:#fff; }
  }
</style>

