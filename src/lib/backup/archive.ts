import { Zip, ZipDeflate, ZipPassThrough, Unzip, UnzipInflate, UnzipPassThrough } from 'fflate';
import type { EmbeddedFont } from '../fonts/embeddedFonts';
import {
  addStoredDatabase,
  deleteStoredDatabase,
  getStoredDatabase,
  getStoredDatabaseIds,
  listDatabases,
  NthuseSqliteDatabase,
  openProjectDatabase,
  persistProjectInSqlite,
  readLegacyProjects,
  reidentifyDatabaseBytes,
  verifySqliteFile,
} from '../database/sqlite';
import type { DatabaseProject } from '../database/model';
import { flushOpenWorkspaces, currentWordBackupSnapshot, notifyBackupRestored } from './registry';
import {
  addStoredImage,
  deleteDocumentFontStore,
  deleteStoredImage,
  imageReferences,
  listWordDocuments,
  newImageKey,
  readStoredImage,
  restoreFonts,
  rewriteImageReferences,
  scopedDocumentKey,
  scopedWordKeys,
  type WordDocumentBackup,
} from './wordData';

const FORMAT = 'nthuse-unified-backup';
const VERSION = 1;
const SPREADSHEET_KEY = 'nthuse-spreadsheet-workbooks-v1';
const STAGE_DB = 'nthuse-backup-stage-v1';
const STAGE_ENTRIES = 'entries';
const STAGE_META = 'metadata';
const MAX_ARCHIVE_BYTES = 256 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 256 * 1024 * 1024;
const MAX_ENTRY_BYTES = 64 * 1024 * 1024;
const MAX_DATABASE_BYTES = 32 * 1024 * 1024;
const MAX_ENTRIES = 5000;
const MEMORY_DOWNLOAD_LIMIT = 64 * 1024 * 1024;
const CHUNK_BYTES = 128 * 1024;
const utf8 = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

type Workspace = 'word' | 'spreadsheet' | 'database';
type EntryKind = 'document' | 'image' | 'fonts' | 'workbook' | 'database' | 'database-metadata';
type ManifestEntry = { path: string; workspace: Workspace; kind: EntryKind; size: number; sha256: string };
type BackupManifest = {
  format: typeof FORMAT;
  version: number;
  backupId: string;
  createdAt: string;
  workspaces: { word: number; spreadsheet: number; database: number };
  limitations: string[];
  entries: ManifestEntry[];
};
type ArchiveFile = {
  path: string;
  workspace: Workspace;
  kind: EntryKind;
  bytes: Uint8Array;
  compressed: boolean;
};
type WordArchiveDocument = {
  sourceId: string;
  name: string;
  values: Record<string, string>;
  images: Record<string, string>;
  fontsPath: string | null;
};
type WorkbookRecord = { id: string; name: string; sheets: unknown[]; updatedAt?: number; [key: string]: unknown };
type DatabaseArchiveMetadata = { sourceId: string; name: string; updatedAt: number; sqlitePath: string };
type WordRestoreItem = {
  sourcePath: string;
  id: string;
  name: string;
  images: Record<string, string>;
  fontsPath: string | null;
};
type RestorePlan = {
  word: WordRestoreItem[];
  images: Array<{ path: string; key: string }>;
  workbooks: Array<{ path: string; id: string; name: string }>;
  databases: Array<{ metadataPath: string; sqlitePath: string; id: string; name: string }>;
};
type StageState = { key: 'state'; status: 'validating' | 'restoring' | 'complete'; plan?: RestorePlan };

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('The backup contains invalid structured data.');
  return value as Record<string, unknown>;
}

function asStringRecord(value: unknown, label: string): Record<string, string> {
  const record = asRecord(value);
  for (const [key, item] of Object.entries(record)) {
    if (typeof item !== 'string') throw new Error(`${label} contains a non-text value for ${key}.`);
  }
  return record as Record<string, string>;
}

function jsonBytes(value: unknown): Uint8Array {
  return utf8.encode(JSON.stringify(value));
}

function parseJson<T>(bytes: Uint8Array, description: string): T {
  try {
    return JSON.parse(utf8Decoder.decode(bytes)) as T;
  } catch {
    throw new Error(`The backup contains invalid ${description} data.`);
  }
}

function concatChunks(chunks: Uint8Array[], length: number): Uint8Array {
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  try {
    const binary = atob(value);
    const result = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) result[index] = binary.charCodeAt(index);
    return result;
  } catch {
    throw new Error('The backup contains invalid embedded-font data.');
  }
}

async function digest(bytes: Uint8Array): Promise<string> {
  if (!crypto.subtle) throw new Error('Secure browser storage is unavailable, so backup integrity cannot be checked.');
  const hash = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function backupDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(STAGE_DB, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STAGE_ENTRIES)) database.createObjectStore(STAGE_ENTRIES);
      if (!database.objectStoreNames.contains(STAGE_META)) database.createObjectStore(STAGE_META, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open temporary backup storage.'));
  });
}

async function stageRequest<T>(
  storeName: string,
  mode: IDBTransactionMode,
  makeRequest: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await backupDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = makeRequest(transaction.objectStore(storeName));
    let result: T;
    request.onsuccess = () => { result = request.result; };
    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error('Could not access temporary backup storage.'));
    };
    transaction.oncomplete = () => {
      database.close();
      resolve(result!);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not write temporary backup storage.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not write temporary backup storage.'));
    };
  });
}

async function stagePut(path: string, bytes: Uint8Array): Promise<void> {
  await stageRequest(STAGE_ENTRIES, 'readwrite', (store) => store.put(bytes, path));
}

async function stageGet(path: string): Promise<Uint8Array> {
  const bytes = await stageRequest<Uint8Array | undefined>(STAGE_ENTRIES, 'readonly', (store) => store.get(path));
  if (!bytes) throw new Error(`A validated backup entry is missing: ${path}`);
  return bytes;
}

async function stageState(): Promise<StageState | undefined> {
  return stageRequest<StageState | undefined>(STAGE_META, 'readonly', (store) => store.get('state'));
}

async function setStageState(value: StageState): Promise<void> {
  await stageRequest(STAGE_META, 'readwrite', (store) => store.put(value));
}

async function clearStaging(): Promise<void> {
  await Promise.all([
    stageRequest(STAGE_ENTRIES, 'readwrite', (store) => store.clear()),
    stageRequest(STAGE_META, 'readwrite', (store) => store.clear()),
  ]);
}

function idFor(index: number): string {
  return String(index).padStart(5, '0');
}

function uniqueName(original: string, existing: Set<string>): string {
  const base = original.trim() || 'Untitled';
  if (!existing.has(base.toLocaleLowerCase())) {
    existing.add(base.toLocaleLowerCase());
    return base;
  }
  let suffix = 1;
  let candidate = `${base} (restored)`;
  while (existing.has(candidate.toLocaleLowerCase())) {
    suffix += 1;
    candidate = `${base} (restored ${suffix})`;
  }
  existing.add(candidate.toLocaleLowerCase());
  return candidate;
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

async function *backupFiles(): AsyncGenerator<ArchiveFile> {
  const activeWord = await currentWordBackupSnapshot();
  const wordDocuments = await listWordDocuments(activeWord);
  const storedWorkbooks = localStorage.getItem(SPREADSHEET_KEY);
  let workbooks: WorkbookRecord[] = [];
  if (storedWorkbooks) {
    try {
      const parsed: unknown = JSON.parse(storedWorkbooks);
      if (!Array.isArray(parsed)) throw new Error();
      workbooks = parsed.map((item) => {
        const record = asRecord(item);
        if (typeof record.id !== 'string' || typeof record.name !== 'string' || !Array.isArray(record.sheets)) throw new Error();
        return record as WorkbookRecord;
      });
    } catch {
      throw new Error('Spreadsheet storage is invalid; repair or export it before creating a backup.');
    }
  }

  const databaseIds = await getStoredDatabaseIds();
  const idSet = new Set(databaseIds);
  const legacy = (await readLegacyProjects()).filter((project) => !idSet.has(project.id));
  const databaseCount = databaseIds.length + legacy.length;
  const counts = { word: wordDocuments.length, spreadsheet: workbooks.length, database: databaseCount };
  const entries: ManifestEntry[] = [];
  let uncompressedBytes = 0;

  const emit = async function* (
    path: string,
    workspace: Workspace,
    kind: EntryKind,
    bytes: Uint8Array,
    compressed = true,
  ): AsyncGenerator<ArchiveFile> {
    if (bytes.byteLength > MAX_ENTRY_BYTES) throw new Error(`${path} is too large for a safe mobile backup.`);
    uncompressedBytes += bytes.byteLength;
    if (uncompressedBytes > MAX_UNCOMPRESSED_BYTES) throw new Error('This backup exceeds the 256 MB safety limit.');
    entries.push({ path, workspace, kind, size: bytes.byteLength, sha256: await digest(bytes) });
    yield { path, workspace, kind, bytes, compressed };
  };

  let imageIndex = 0;
  for (let documentIndex = 0; documentIndex < wordDocuments.length; documentIndex++) {
    const document = wordDocuments[documentIndex];
    let body: unknown;
    try {
      body = JSON.parse(document.values['edentext-doc']);
    } catch {
      throw new Error(`Word document “${document.name}” has invalid saved content and was not backed up.`);
    }
    if (!body || typeof body !== 'object' || (body as { type?: unknown }).type !== 'doc') {
      throw new Error(`Word document “${document.name}” has invalid saved content and was not backed up.`);
    }

    const images: Record<string, string> = {};
    for (const key of imageReferences(document.values)) {
      const image = await readStoredImage(key);
      if (!image?.startsWith('data:')) throw new Error(`Word document “${document.name}” is missing an image required for backup.`);
      const path = `word/images/${idFor(imageIndex++)}.txt`;
      images[key] = path;
      yield* emit(path, 'word', 'image', utf8.encode(image), false);
    }

    let fontsPath: string | null = null;
    if (document.fonts.length) {
      fontsPath = `word/fonts/${idFor(documentIndex)}.json`;
      const fonts = document.fonts.map((font) => ({
        family: font.family,
        weight: font.weight,
        style: font.style,
        data: base64(font.data),
      }));
      yield* emit(fontsPath, 'word', 'fonts', jsonBytes(fonts));
    }

    const archiveDocument: WordArchiveDocument = {
      sourceId: document.id,
      name: document.name,
      values: document.values,
      images,
      fontsPath,
    };
    yield* emit(`word/documents/${idFor(documentIndex)}.json`, 'word', 'document', jsonBytes(archiveDocument));
  }

  for (let index = 0; index < workbooks.length; index++) {
    yield* emit(`spreadsheet/workbooks/${idFor(index)}.json`, 'spreadsheet', 'workbook', jsonBytes(workbooks[index]));
  }

  let databaseIndex = 0;
  for (const id of databaseIds) {
    const stored = await getStoredDatabase(id);
    if (!stored) throw new Error(`Database ${id} disappeared while the backup was being created.`);
    if (stored.bytes.byteLength > MAX_DATABASE_BYTES) {
      throw new Error(`Database “${stored.name}” exceeds the 32 MB safe restore limit.`);
    }
    const base = `database/projects/${idFor(databaseIndex++)}`;
    yield* emit(`${base}.sqlite`, 'database', 'database', stored.bytes, false);
    yield* emit(`${base}.json`, 'database', 'database-metadata', jsonBytes({
      sourceId: stored.id, name: stored.name, updatedAt: stored.updatedAt, sqlitePath: `${base}.sqlite`,
    }));
  }

  for (const project of legacy) {
    const database = await NthuseSqliteDatabase.create();
    try {
      persistProjectInSqlite(database, project);
      const bytes = database.exportBytes();
      if (bytes.byteLength > MAX_DATABASE_BYTES) {
        throw new Error(`Legacy database “${project.name}” exceeds the 32 MB safe restore limit.`);
      }
      const base = `database/projects/${idFor(databaseIndex++)}`;
      yield* emit(`${base}.sqlite`, 'database', 'database', bytes, false);
      yield* emit(`${base}.json`, 'database', 'database-metadata', jsonBytes({
        sourceId: project.id, name: project.name, updatedAt: project.updatedAt, sqlitePath: `${base}.sqlite`,
      }));
    } finally {
      database.close();
    }
  }

  const manifest: BackupManifest = {
    format: FORMAT,
    version: VERSION,
    backupId: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    workspaces: counts,
    limitations: ['Word recovery snapshots and broken-load quarantine are not included.'],
    entries,
  };
  yield { path: 'manifest.json', workspace: 'word', kind: 'document', bytes: jsonBytes(manifest), compressed: true };
}

async function writeZipEntry(
  zip: Zip,
  item: ArchiveFile,
  waitForWrites: () => Promise<void>,
): Promise<void> {
  const stream = item.compressed ? new ZipDeflate(item.path, { level: 1 }) : new ZipPassThrough(item.path);
  zip.add(stream);
  if (item.bytes.length === 0) {
    stream.push(new Uint8Array(0), true);
    await waitForWrites();
    return;
  }
  for (let offset = 0; offset < item.bytes.length; offset += CHUNK_BYTES) {
    const end = Math.min(offset + CHUNK_BYTES, item.bytes.length);
    stream.push(item.bytes.subarray(offset, end), end === item.bytes.length);
    await waitForWrites();
  }
}

export async function streamBackup(
  writeChunk: (bytes: Uint8Array) => Promise<void>,
  onProgress: (message: string) => void,
): Promise<void> {
  await flushOpenWorkspaces(onProgress);
  const files = backupFiles();
  let writeError: unknown;
  let outputQueue = Promise.resolve();
  const zip = new Zip((error, chunk) => {
    if (error) {
      writeError = error;
      return;
    }
    if (chunk && writeError === undefined) {
      outputQueue = outputQueue.then(() => writeChunk(chunk)).catch((error: unknown) => { writeError = error; });
    }
  });
  let completed = 0;
  const waitForWrites = async () => {
    await outputQueue;
    if (writeError !== undefined) throw new Error(messageOf(writeError, 'Could not write the backup archive.'));
  };
  try {
    for await (const item of files) {
      onProgress(`Adding ${item.workspace}: ${item.path.split('/').at(-1)}`);
      await writeZipEntry(zip, item, waitForWrites);
      completed += 1;
      if (completed > MAX_ENTRIES) throw new Error('This backup contains too many entries.');
    }
    zip.end();
    await waitForWrites();
  } catch (error) {
    zip.terminate();
    throw error;
  }
}

function allowedArchivePath(path: string): boolean {
  return path === 'manifest.json'
    || /^word\/(?:documents|images|fonts)\/[0-9]{5}\.(?:json|txt)$/.test(path)
    || /^spreadsheet\/workbooks\/[0-9]{5}\.json$/.test(path)
    || /^database\/projects\/[0-9]{5}\.(?:json|sqlite)$/.test(path);
}

function workspaceAndKind(path: string): { workspace: Workspace; kind: EntryKind } | undefined {
  if (/^word\/documents\/[0-9]{5}\.json$/.test(path)) return { workspace: 'word', kind: 'document' };
  if (/^word\/images\/[0-9]{5}\.txt$/.test(path)) return { workspace: 'word', kind: 'image' };
  if (/^word\/fonts\/[0-9]{5}\.json$/.test(path)) return { workspace: 'word', kind: 'fonts' };
  if (/^spreadsheet\/workbooks\/[0-9]{5}\.json$/.test(path)) return { workspace: 'spreadsheet', kind: 'workbook' };
  if (/^database\/projects\/[0-9]{5}\.sqlite$/.test(path)) return { workspace: 'database', kind: 'database' };
  if (/^database\/projects\/[0-9]{5}\.json$/.test(path)) return { workspace: 'database', kind: 'database-metadata' };
  return undefined;
}

function validateManifest(value: unknown): BackupManifest {
  const manifest = asRecord(value);
  if (manifest.format !== FORMAT) throw new Error('This file is not an Nthuse backup.');
  if (manifest.version !== VERSION) throw new Error(`Unsupported Nthuse backup version (${String(manifest.version)}).`);
  if (typeof manifest.backupId !== 'string' || typeof manifest.createdAt !== 'string' || !Number.isFinite(Date.parse(manifest.createdAt))) {
    throw new Error('The backup manifest is incomplete or invalid.');
  }
  const workspaceCounts = asRecord(manifest.workspaces);
  for (const workspace of ['word', 'spreadsheet', 'database'] as const) {
    if (!Number.isInteger(workspaceCounts[workspace]) || Number(workspaceCounts[workspace]) < 0) {
      throw new Error('The backup manifest has invalid workspace counts.');
    }
  }
  if (!Array.isArray(manifest.entries) || manifest.entries.length > MAX_ENTRIES) {
    throw new Error('The backup manifest has an invalid entry list.');
  }
  const seen = new Set<string>();
  const entries = manifest.entries.map((entry) => {
    const item = asRecord(entry);
    if (typeof item.path !== 'string' || !allowedArchivePath(item.path) || item.path === 'manifest.json') {
      throw new Error('The backup contains an unsafe or unsupported file path.');
    }
    const kind = workspaceAndKind(item.path);
    if (!kind || item.workspace !== kind.workspace || item.kind !== kind.kind) {
      throw new Error('The backup manifest does not match its workspace files.');
    }
    if (seen.has(item.path)) throw new Error('The backup contains duplicate file paths.');
    seen.add(item.path);
    if (!Number.isInteger(item.size) || Number(item.size) < 0 || Number(item.size) > MAX_ENTRY_BYTES
      || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256)) {
      throw new Error('The backup manifest contains invalid file integrity data.');
    }
    return item as ManifestEntry;
  });
  return {
    format: FORMAT,
    version: VERSION,
    backupId: manifest.backupId,
    createdAt: manifest.createdAt,
    workspaces: {
      word: Number(workspaceCounts.word),
      spreadsheet: Number(workspaceCounts.spreadsheet),
      database: Number(workspaceCounts.database),
    },
    limitations: Array.isArray(manifest.limitations) ? manifest.limitations.filter((item): item is string => typeof item === 'string') : [],
    entries,
  };
}

async function stageArchive(file: File, onProgress: (message: string) => void): Promise<BackupManifest> {
  if (!file.size || file.size > MAX_ARCHIVE_BYTES) throw new Error('The backup file is empty or larger than the 256 MB safety limit.');
  if (!file.stream) throw new Error('This browser cannot safely stream backup files. Use an up-to-date browser and try again.');
  await clearStaging();
  await setStageState({ key: 'state', status: 'validating' });
  let manifest: BackupManifest | undefined;
  let total = 0;
  let entryCount = 0;
  let failure: Error | undefined;
  const observed = new Map<string, { size: number; sha256: string }>();
  let processing = Promise.resolve();
  const unzip = new Unzip((entry) => {
    if (failure) return;
    if (!allowedArchivePath(entry.name)) {
      failure = new Error('The backup contains an unsafe or unsupported file path.');
      return;
    }
    if (entry.name !== 'manifest.json' && manifest) {
      failure = new Error('The backup manifest must be the final archive entry.');
      return;
    }
    if (entry.originalSize !== undefined && entry.originalSize > MAX_ENTRY_BYTES) {
      failure = new Error(`A backup entry exceeds the ${MAX_ENTRY_BYTES / 1024 / 1024} MB safety limit.`);
      return;
    }
    entryCount += 1;
    if (entryCount > MAX_ENTRIES + 1) {
      failure = new Error('The backup contains too many entries.');
      return;
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    entry.ondata = (error, chunk, final) => {
      if (failure) return;
      if (error) {
        failure = new Error(`Could not decompress ${entry.name}.`);
        return;
      }
      if (chunk?.byteLength) {
        size += chunk.byteLength;
        total += chunk.byteLength;
        if (size > MAX_ENTRY_BYTES || total > MAX_UNCOMPRESSED_BYTES) {
          failure = new Error('The backup expands beyond the safe storage limit.');
          return;
        }
        chunks.push(chunk);
      }
      if (!final) return;
      const bytes = concatChunks(chunks, size);
      processing = processing.then(async () => {
        if (entry.name === 'manifest.json') {
          if (manifest) throw new Error('The backup contains more than one manifest.');
          if (bytes.byteLength > 1024 * 1024) throw new Error('The backup manifest is too large.');
          manifest = validateManifest(parseJson(bytes, 'manifest'));
        } else {
          if (observed.has(entry.name)) throw new Error('The backup contains duplicate file paths.');
          const hash = await digest(bytes);
          await stagePut(entry.name, bytes);
          observed.set(entry.name, { size: bytes.byteLength, sha256: hash });
          onProgress(`Validating ${entry.name.split('/').at(-1)}`);
        }
      }).catch((caught: unknown) => {
        failure = caught instanceof Error ? caught : new Error('Could not validate the backup archive.');
      });
    };
    try {
      entry.start();
    } catch (error) {
      failure = error instanceof Error ? error : new Error(`Could not read ${entry.name}.`);
    }
  });
  unzip.register(UnzipInflate);
  unzip.register(UnzipPassThrough);

  try {
    const reader = file.stream().getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      unzip.push(value, false);
      await processing;
      if (failure) throw failure;
    }
    unzip.push(new Uint8Array(0), true);
    await processing;
    if (failure) throw failure;
    if (!manifest) throw new Error('The backup has no valid manifest.');
    if (observed.size !== manifest.entries.length) throw new Error('The backup is incomplete or contains unlisted files.');
    for (const expected of manifest.entries) {
      const actual = observed.get(expected.path);
      if (!actual || actual.size !== expected.size || actual.sha256 !== expected.sha256) {
        throw new Error(`Backup integrity check failed for ${expected.path}.`);
      }
    }
    return manifest;
  } catch (error) {
    await clearStaging();
    throw error;
  }
}

async function stageJson<T>(path: string, description: string): Promise<T> {
  return parseJson(await stageGet(path), description);
}

function manifestEntries(manifest: BackupManifest, kind: EntryKind): ManifestEntry[] {
  return manifest.entries.filter((entry) => entry.kind === kind);
}

function requireManifestEntry(manifest: BackupManifest, path: string, kind: EntryKind): void {
  const entry = manifest.entries.find((item) => item.path === path && item.kind === kind);
  if (!entry) throw new Error(`The backup is missing required data: ${path}`);
}

function parseFonts(value: unknown): EmbeddedFont[] {
  if (!Array.isArray(value)) throw new Error('The backup contains invalid embedded-font data.');
  return value.map((raw) => {
    const font = asRecord(raw);
    if (typeof font.family !== 'string' || !['normal', 'bold'].includes(String(font.weight))
      || !['normal', 'italic'].includes(String(font.style)) || typeof font.data !== 'string') {
      throw new Error('The backup contains invalid embedded-font data.');
    }
    return {
      family: font.family,
      weight: font.weight as EmbeddedFont['weight'],
      style: font.style as EmbeddedFont['style'],
      data: fromBase64(font.data),
    };
  });
}

async function validateBackupContents(manifest: BackupManifest): Promise<void> {
  const docs = manifestEntries(manifest, 'document');
  const workbooks = manifestEntries(manifest, 'workbook');
  const databaseMetadata = manifestEntries(manifest, 'database-metadata');
  const databaseFiles = manifestEntries(manifest, 'database');
  if (docs.length !== manifest.workspaces.word || workbooks.length !== manifest.workspaces.spreadsheet
    || databaseMetadata.length !== manifest.workspaces.database || databaseFiles.length !== manifest.workspaces.database) {
    throw new Error('The backup workspace counts do not match its contents.');
  }

  const imagePaths = new Set(manifestEntries(manifest, 'image').map((entry) => entry.path));
  const fontPaths = new Set(manifestEntries(manifest, 'fonts').map((entry) => entry.path));
  const referencedImagePaths = new Set<string>();
  const referencedFontPaths = new Set<string>();
  for (const entry of docs) {
    const document = asRecord(await stageJson(entry.path, 'Word document'));
    if (typeof document.sourceId !== 'string' || typeof document.name !== 'string') throw new Error('The backup has invalid Word document metadata.');
    const values = asStringRecord(document.values, 'Word document data');
    if (Object.keys(values).some((key) => !WORD_KEY_SET.has(key))
      || typeof values['edentext-doc'] !== 'string') {
      throw new Error('The backup contains unsupported or invalid Word document data.');
    }
    const body = parseJson<Record<string, unknown>>(utf8.encode(values['edentext-doc']), 'Word document');
    if (body.type !== 'doc') throw new Error('A Word document in the backup is not a valid editor document.');
    const imageMap = asRecord(document.images);
    const refs = new Set(imageReferences(values));
    if (Object.keys(imageMap).length !== refs.size) throw new Error('The backup has incomplete Word image references.');
    for (const key of refs) {
      const path = imageMap[key];
      if (typeof path !== 'string' || !imagePaths.has(path)) throw new Error('The backup is missing a Word image.');
      referencedImagePaths.add(path);
      const image = utf8Decoder.decode(await stageGet(path));
      if (!image.startsWith('data:')) throw new Error('The backup contains invalid Word image data.');
    }
    if (document.fontsPath !== null) {
      if (typeof document.fontsPath !== 'string' || !fontPaths.has(document.fontsPath)) throw new Error('The backup is missing embedded fonts.');
      referencedFontPaths.add(document.fontsPath);
      parseFonts(await stageJson(document.fontsPath, 'embedded-font'));
    }
  }
  if (referencedImagePaths.size !== imagePaths.size || referencedFontPaths.size !== fontPaths.size) {
    throw new Error('The backup contains unreferenced Word assets.');
  }

  for (const entry of workbooks) {
    const workbook = asRecord(await stageJson(entry.path, 'Spreadsheet workbook'));
    if (typeof workbook.id !== 'string' || typeof workbook.name !== 'string' || !Array.isArray(workbook.sheets)) {
      throw new Error('The backup contains an invalid Spreadsheet workbook.');
    }
  }

  const databasePaths = new Set(databaseFiles.map((entry) => entry.path));
  const referencedDatabasePaths = new Set<string>();
  for (const entry of databaseMetadata) {
    const metadata = asRecord(await stageJson(entry.path, 'Database metadata'));
    if (typeof metadata.sourceId !== 'string' || typeof metadata.name !== 'string'
      || !Number.isFinite(metadata.updatedAt) || typeof metadata.sqlitePath !== 'string'
      || !databasePaths.has(metadata.sqlitePath)) {
      throw new Error('The backup contains invalid Database project metadata.');
    }
    if (referencedDatabasePaths.has(metadata.sqlitePath)) throw new Error('The backup contains duplicate Database metadata references.');
    referencedDatabasePaths.add(metadata.sqlitePath);
    const bytes = await stageGet(metadata.sqlitePath);
    if (bytes.byteLength > MAX_DATABASE_BYTES) throw new Error('A Database project exceeds the 32 MB restore limit.');
    await verifySqliteFile(bytes);
    const opened = await openProjectDatabase(metadata.sourceId, metadata.name, bytes);
    try {
      const project = opened.project as DatabaseProject;
      if (!Array.isArray(project.tables) || !Array.isArray(project.relationships) || !Array.isArray(project.savedQueries)
        || !Array.isArray(project.forms) || !Array.isArray(project.reports)) {
        throw new Error(`Database “${metadata.name}” has invalid Nthuse project metadata.`);
      }
    } finally {
      opened.database.close();
    }
  }
  if (referencedDatabasePaths.size !== databasePaths.size) throw new Error('The backup contains unreferenced SQLite files.');

}

const WORD_KEY_SET = new Set([
  'edentext-doc', 'edentext-doc-name', 'edentext-doc-format', 'edentext-doc-protected', 'edentext-doc-properties',
  'edentext-doc-language', 'edentext-doc-language-other', 'edentext-styles', 'edentext-balance-spaces',
  'edentext-page-numbering', 'edentext-page-format', 'edentext-page-orientation', 'edentext-fold-marks',
  'edentext-line-grid', 'edentext-hf-sections', 'edentext-header', 'edentext-header-first', 'edentext-header-even',
  'edentext-footer', 'edentext-footer-first', 'edentext-footer-even', 'edentext-hf-different-first',
  'edentext-hf-odd-even', 'edentext-hf-distances', 'edentext-spacing-model', 'edentext-spacing-at-page-start',
  'edentext-record-changes', 'edentext-record-lock', 'edentext-page-margins', 'edentext-page-rtl',
  'edentext-tab-interval', 'edentext-page-decor', 'edentext-notes', 'edentext-line-numbering',
  'edentext-hyphenation', 'edentext-ai-chat',
]);

async function namesInWordStorage(): Promise<Set<string>> {
  const documents = await listWordDocuments(await currentWordBackupSnapshot());
  return new Set(documents.map((document) => document.name.toLocaleLowerCase()));
}

async function makeRestorePlan(manifest: BackupManifest): Promise<RestorePlan> {
  if (manifest.workspaces.word && localStorage.getItem('edentext-keep-documents') === 'none') {
    throw new Error('Word retention is set to Never. Change it in Word settings before restoring documents.');
  }
  const wordNames = await namesInWordStorage();
  const word: WordRestoreItem[] = [];
  const imagePaths = new Set<string>();
  for (const entry of manifestEntries(manifest, 'document')) {
    const document = await stageJson<WordArchiveDocument>(entry.path, 'Word document');
    const id = newId('restore');
    const name = uniqueName(document.name, wordNames);
    for (const path of Object.values(document.images)) imagePaths.add(path);
    word.push({ sourcePath: entry.path, id, name, images: document.images, fontsPath: document.fontsPath });
  }
  const images = [...imagePaths].map((path) => ({ path, key: newImageKey() }));

  const workbookRaw = localStorage.getItem(SPREADSHEET_KEY);
  const existingWorkbooks: WorkbookRecord[] = workbookRaw ? (() => {
    try {
      const data: unknown = JSON.parse(workbookRaw);
      if (!Array.isArray(data)) throw new Error();
      return data as WorkbookRecord[];
    } catch {
      throw new Error('Spreadsheet storage is invalid; no data was restored.');
    }
  })() : [];
  const workbookNames = new Set(existingWorkbooks.map((workbook) => workbook.name.toLocaleLowerCase()));
  const workbooks: RestorePlan['workbooks'] = [];
  for (const entry of manifestEntries(manifest, 'workbook')) {
    const workbook = await stageJson<WorkbookRecord>(entry.path, 'Spreadsheet workbook');
    workbooks.push({ path: entry.path, id: newId('workbook'), name: uniqueName(workbook.name, workbookNames) });
  }

  const existingDatabases = await listDatabases();
  const databaseNames = new Set(existingDatabases.map((database) => database.name.toLocaleLowerCase()));
  const catalogIds = new Set(await getStoredDatabaseIds());
  for (const project of await readLegacyProjects()) if (!catalogIds.has(project.id)) databaseNames.add(project.name.toLocaleLowerCase());
  const databases: RestorePlan['databases'] = [];
  for (const entry of manifestEntries(manifest, 'database-metadata')) {
    const metadata = await stageJson<DatabaseArchiveMetadata>(entry.path, 'Database metadata');
    databases.push({
      metadataPath: entry.path,
      sqlitePath: metadata.sqlitePath,
      id: newId('database'),
      name: uniqueName(metadata.name, databaseNames),
    });
  }
  return { word, images, workbooks, databases };
}

async function commitWord(plan: RestorePlan): Promise<void> {
  const imageKeys = new Map(plan.images.map((image) => [image.path, image.key]));
  for (const image of plan.images) {
    const data = utf8Decoder.decode(await stageGet(image.path));
    await addStoredImage(image.key, data);
  }
  for (const item of plan.word) {
    const document = await stageJson<WordArchiveDocument>(item.sourcePath, 'Word document');
    const replacements = new Map(Object.entries(item.images).map(([sourceKey, path]) => {
      const replacement = imageKeys.get(path);
      if (!replacement) throw new Error('A restored Word image mapping is missing.');
      return [sourceKey, replacement];
    }));
    for (const [key, raw] of Object.entries(document.values)) {
      const value = rewriteImageReferences(raw, replacements);
      localStorage.setItem(scopedDocumentKey(item.id, key), value);
    }
    localStorage.setItem(scopedDocumentKey(item.id, 'edentext-doc-name'), item.name);
    if (item.fontsPath) {
      const fonts = parseFonts(await stageJson(item.fontsPath, 'embedded-font'));
      await restoreFonts(item.id, fonts);
    }
    localStorage.setItem(`edentext-live@${item.id}`, String(-Date.now()));
  }
}

async function commitWorkbooks(plan: RestorePlan): Promise<void> {
  if (!plan.workbooks.length) return;
  const currentRaw = localStorage.getItem(SPREADSHEET_KEY);
  let current: WorkbookRecord[] = [];
  if (currentRaw) {
    try {
      const parsed: unknown = JSON.parse(currentRaw);
      if (!Array.isArray(parsed)) throw new Error();
      current = parsed as WorkbookRecord[];
    } catch {
      throw new Error('Spreadsheet storage became invalid before restore could finish.');
    }
  }
  const restored: WorkbookRecord[] = [];
  for (const item of plan.workbooks) {
    const source = await stageJson<WorkbookRecord>(item.path, 'Spreadsheet workbook');
    restored.push({ ...source, id: item.id, name: item.name, updatedAt: Date.now() });
  }
  const ids = new Set([...current, ...restored].map((workbook) => workbook.id));
  if (ids.size !== current.length + restored.length) throw new Error('A Spreadsheet ID collision prevented a safe restore.');
  localStorage.setItem(SPREADSHEET_KEY, JSON.stringify([...current, ...restored].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))));
}

async function commitDatabases(plan: RestorePlan): Promise<void> {
  for (const item of plan.databases) {
    const metadata = await stageJson<DatabaseArchiveMetadata>(item.metadataPath, 'Database metadata');
    const updatedAt = Date.now();
    const sourceBytes = await stageGet(item.sqlitePath);
    const bytes = await reidentifyDatabaseBytes(sourceBytes, item.id, item.name, updatedAt);
    await addStoredDatabase(item.id, item.name, updatedAt, bytes);
  }
}

async function rollback(plan: RestorePlan): Promise<void> {
  const failures: string[] = [];
  for (const item of plan.databases) {
    try { await deleteStoredDatabase(item.id); } catch (error) { failures.push(messageOf(error, 'Could not remove a partial Database restore.')); }
  }
  if (plan.workbooks.length) {
    try {
      const ids = new Set(plan.workbooks.map((item) => item.id));
      const raw = localStorage.getItem(SPREADSHEET_KEY);
      if (raw) {
        const current: unknown = JSON.parse(raw);
        if (Array.isArray(current)) {
          localStorage.setItem(SPREADSHEET_KEY, JSON.stringify(current.filter((item) =>
            !item || typeof item !== 'object' || !ids.has(String((item as WorkbookRecord).id)))));
        }
      }
    } catch (error) { failures.push(messageOf(error, 'Could not remove partial Spreadsheet copies.')); }
  }
  for (const item of plan.word) {
    for (const key of scopedWordKeys(item.id)) localStorage.removeItem(key);
    localStorage.removeItem(`edentext-live@${item.id}`);
    try { await deleteDocumentFontStore(item.id); } catch (error) { failures.push(messageOf(error, 'Could not remove partial Word fonts.')); }
  }
  for (const image of plan.images) {
    try { await deleteStoredImage(image.key); } catch (error) { failures.push(messageOf(error, 'Could not remove a partial Word image.')); }
  }
  if (failures.length) throw new Error(`Some partially restored copies need cleanup: ${failures.join(' ')}`);
}

export async function recoverInterruptedRestore(): Promise<string | undefined> {
  const previous = await stageState();
  if (!previous) return undefined;
  if (previous.status === 'restoring' && previous.plan) {
    await rollback(previous.plan);
    await clearStaging();
    return 'An interrupted restore was rolled back. Existing work was not changed.';
  }
  await clearStaging();
  return undefined;
}

export async function restoreBackup(
  file: File,
  onProgress: (message: string) => void,
): Promise<{ word: number; spreadsheet: number; database: number }> {
  const manifest = await stageArchive(file, onProgress);
  let plan: RestorePlan | undefined;
  try {
    onProgress('Checking all workspace data before restoring…');
    await validateBackupContents(manifest);
    plan = await makeRestorePlan(manifest);
    await setStageState({ key: 'state', status: 'restoring', plan });
    onProgress('Restoring Word documents and assets…');
    await commitWord(plan);
    onProgress('Restoring Spreadsheet workbooks…');
    await commitWorkbooks(plan);
    onProgress('Restoring Database projects…');
    await commitDatabases(plan);
    await setStageState({ key: 'state', status: 'complete' });
    await clearStaging();
    notifyBackupRestored();
    return manifest.workspaces;
  } catch (error) {
    if (plan) {
      try {
        await rollback(plan);
        await clearStaging();
      } catch (rollbackError) {
        await setStageState({ key: 'state', status: 'restoring', plan });
        throw new Error(`${messageOf(error, 'Restore failed.')} ${messageOf(rollbackError, 'Partial restore cleanup is pending.')}`);
      }
    } else {
      await clearStaging();
    }
    throw error;
  }
}

export async function createBackup(
  writeChunk: (bytes: Uint8Array) => Promise<void>,
  onProgress: (message: string) => void,
): Promise<void> {
  await streamBackup(writeChunk, onProgress);
}

export const MAX_BACKUP_MEMORY_DOWNLOAD_BYTES = MEMORY_DOWNLOAD_LIMIT;
