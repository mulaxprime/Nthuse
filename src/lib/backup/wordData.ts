import type { EmbeddedFont } from '../fonts/embeddedFonts';
import { addImage, deleteImage, readImage } from '../storage/imageStore';
import { idbRequest, openDb } from '../storage/idb';

export const WORD_DOCUMENT_KEYS = [
  'edentext-doc',
  'edentext-doc-name',
  'edentext-doc-format',
  'edentext-doc-protected',
  'edentext-doc-properties',
  'edentext-doc-language',
  'edentext-doc-language-other',
  'edentext-styles',
  'edentext-balance-spaces',
  'edentext-page-numbering',
  'edentext-page-format',
  'edentext-page-orientation',
  'edentext-fold-marks',
  'edentext-line-grid',
  'edentext-hf-sections',
  'edentext-header',
  'edentext-header-first',
  'edentext-header-even',
  'edentext-footer',
  'edentext-footer-first',
  'edentext-footer-even',
  'edentext-hf-different-first',
  'edentext-hf-odd-even',
  'edentext-hf-distances',
  'edentext-spacing-model',
  'edentext-spacing-at-page-start',
  'edentext-record-changes',
  'edentext-record-lock',
  'edentext-page-margins',
  'edentext-page-rtl',
  'edentext-tab-interval',
  'edentext-page-decor',
  'edentext-notes',
  'edentext-line-numbering',
  'edentext-hyphenation',
  'edentext-ai-chat',
] as const;

export type WordDocumentBackup = {
  id: string;
  name: string;
  values: Record<string, string>;
  fonts: EmbeddedFont[];
};

const LIVE_PREFIX = 'edentext-live@';
const IMAGE_PREFIX = 'idb:';
const FONT_SUFFIX = 'edentext-fonts';
const FONT_STORE = 'fonts';

export function scopedDocumentKey(id: string, key: string): string {
  return id ? `${key}@${id}` : key;
}

function documentName(values: Record<string, string>): string {
  const fromName = values['edentext-doc-name']?.trim();
  if (fromName) return fromName;
  try {
    const doc = JSON.parse(values['edentext-doc'] ?? 'null') as { content?: Array<{ text?: string; content?: unknown[] }> } | null;
    const firstText = (node: { text?: string; content?: unknown[] }): string => {
      if (node.text?.trim()) return node.text.trim();
      for (const child of node.content ?? []) {
        const found = firstText(child as { text?: string; content?: unknown[] });
        if (found) return found;
      }
      return '';
    };
    return firstText(doc ?? {}).slice(0, 80) || 'Untitled document';
  } catch {
    return 'Untitled document';
  }
}

export function wordDocumentFromStorage(
  id: string,
  storage: Storage,
  fonts: EmbeddedFont[] = [],
): WordDocumentBackup | undefined {
  const values: Record<string, string> = {};
  for (const key of WORD_DOCUMENT_KEYS) {
    const value = storage.getItem(scopedDocumentKey(id, key));
    if (value !== null) values[key] = value;
  }
  if (!values['edentext-doc']) return undefined;
  return { id, name: documentName(values), values, fonts };
}

async function fontsForDocument(id: string): Promise<EmbeddedFont[]> {
  const database = await openDb(`${FONT_SUFFIX}${id ? `@${id}` : ''}`, FONT_STORE);
  try {
    return await idbRequest<EmbeddedFont[] | undefined>(database, FONT_STORE, 'readonly', (store) => store.get('current')) ?? [];
  } finally {
    database.close();
  }
}

export async function listWordDocuments(active?: WordDocumentBackup): Promise<WordDocumentBackup[]> {
  const ids = new Set<string>();
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key?.startsWith(LIVE_PREFIX)) ids.add(key.slice(LIVE_PREFIX.length));
  }
  if (active) ids.add(active.id);

  const documents: WordDocumentBackup[] = [];
  for (const id of ids) {
    const current = active?.id === id
      ? active
      : wordDocumentFromStorage(id, localStorage, await fontsForDocument(id));
    if (current) documents.push(current);
  }
  if (active && !documents.some((document) => document.id === active.id)) documents.push(active);
  return documents;
}

export async function readStoredImage(key: string): Promise<string | undefined> {
  return readImage(key);
}

export async function addStoredImage(key: string, value: string): Promise<void> {
  await addImage(key, value);
}

export async function deleteStoredImage(key: string): Promise<void> {
  await deleteImage(key);
}

export function imageReferences(values: Record<string, string>): string[] {
  const refs = new Set<string>();
  for (const value of Object.values(values)) {
    for (const [, key] of value.matchAll(/idb:([a-z0-9]+)/g)) refs.add(key);
  }
  return [...refs];
}

export function rewriteImageReferences(value: string, replacements: Map<string, string>): string {
  return value.replace(/idb:([a-z0-9]+)/g, (reference, key: string) => {
    const replacement = replacements.get(key);
    if (!replacement) throw new Error(`The backup is missing a required Word image (${key}).`);
    return IMAGE_PREFIX + replacement;
  });
}

export function newImageKey(): string {
  return `backup${crypto.randomUUID().replaceAll('-', '').toLowerCase()}`;
}

export async function restoreFonts(id: string, fonts: EmbeddedFont[]): Promise<void> {
  const database = await openDb(`${FONT_SUFFIX}@${id}`, FONT_STORE);
  try {
    await idbRequest(database, FONT_STORE, 'readwrite', (store) => store.put(fonts, 'current'));
  } finally {
    database.close();
  }
}

export async function deleteDocumentFontStore(id: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(`${FONT_SUFFIX}@${id}`);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('Could not remove a partial Word font restore.'));
    request.onblocked = () => reject(new Error('A Word font store is still open; close other Nthuse tabs and retry.'));
  });
}

export function scopedWordKeys(id: string): string[] {
  return WORD_DOCUMENT_KEYS.map((key) => scopedDocumentKey(id, key));
}

export function wordImagePrefix(): string {
  return IMAGE_PREFIX;
}
