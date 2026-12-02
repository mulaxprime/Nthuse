import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Workbook, type WorkbookInstance } from '@fortune-sheet/react';
import type { Sheet } from '@fortune-sheet/core';
import {
  exportToolBarItem,
  FortuneExcelHelper,
  importToolBarItem,
  transformExcelToFortune,
  transformFortuneToExcel,
} from '@corbe30/fortune-excel';
import type { IFileType } from '@corbe30/fortune-excel/dist/common/ICommon';
import { installFillHandleTouchSupport } from './touchFillHandle';
import { installCellSelectTouchSupport } from './touchCellSelect';
import { registerBackupFlusher } from '../backup/registry';
import '@fortune-sheet/react/dist/index.css';
import './workbookWorkspace.css';

const STORAGE_KEY = 'nthuse-spreadsheet-workbooks-v1';

type WorkbookFile = {
  id: string;
  name: string;
  sheets: Sheet[];
  updatedAt: number;
};

type AutomaticStorageState = 'saving' | 'current' | 'failed';
type ManualSaveState = 'ready' | 'saving' | 'saved' | 'failed';
type TransferState = 'idle' | 'working' | 'done' | 'failed';

const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

function workbookInputSheets(sheets: Sheet[]): Sheet[] {
  return sheets.map((sheet) => {
    if (!sheet.data) return sheet;
    const { data, ...metadata } = sheet;
    const celldata = data.flatMap((row, r) => row.flatMap((cell, c) =>
      cell == null ? [] : [{ r, c, v: cell }],
    ));
    return { ...metadata, celldata };
  });
}

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `sheet-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function blankSheets(): Sheet[] {
  return [{ name: 'Sheet1' }];
}

function readWorkbooks(): WorkbookFile[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((item): item is WorkbookFile =>
      item && typeof item === 'object' &&
      typeof item.id === 'string' && typeof item.name === 'string' && Array.isArray(item.sheets),
    ).map((item) => ({ ...item, sheets: workbookInputSheets(item.sheets) }));
  } catch {
    return [];
  }
}

function createWorkbook(name = 'Untitled spreadsheet'): WorkbookFile {
  return { id: newId(), name, sheets: blankSheets(), updatedAt: Date.now() };
}

function initialState() {
  const documents = readWorkbooks();
  const current = documents[0] ?? createWorkbook();
  return { documents, current };
}

function WorkbookWorkspace() {
  const [initial] = useState(initialState);
  const [documents, setDocuments] = useState(initial.documents);
  const [activeId, setActiveId] = useState(initial.current.id);
  const [name, setName] = useState(initial.current.name);
  const [sheets, setSheets] = useState<Sheet[]>(initial.current.sheets);
  const [workbookKey, setWorkbookKey] = useState(0);
  const [automaticStorageState, setAutomaticStorageState] = useState<AutomaticStorageState>('saving');
  const [manualSaveState, setManualSaveState] = useState<ManualSaveState>('ready');
  const [transferState, setTransferState] = useState<TransferState>('idle');
  const [transferMessage, setTransferMessage] = useState('');
  const [error, setError] = useState('');
  const sheetRef = useRef<WorkbookInstance>(null);
  const workbookContainerRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const saveRevision = useRef(0);
  const documentsRef = useRef(documents);
  documentsRef.current = documents;
  const latest = useRef({ documents, activeId, name, sheets });
  latest.current = { documents, activeId, name, sheets };
  const toolbarItems = [importToolBarItem(), exportToolBarItem()];

  useEffect(() => {
    const container = workbookContainerRef.current;
    if (!container) return;
    const uninstallFill = installFillHandleTouchSupport(container, () => sheetRef.current);
    const uninstallCellSelect = installCellSelectTouchSupport(container);
    return () => {
      uninstallFill();
      uninstallCellSelect();
    };
  }, []);

  const markPendingSave = useCallback(() => {
    saveRevision.current += 1;
    setAutomaticStorageState('saving');
    setManualSaveState('ready');
    setError('');
  }, []);

  useEffect(() => () => {
    const state = latest.current;
    const record: WorkbookFile = {
      id: state.activeId,
      name: state.name.trim() || 'Untitled spreadsheet',
      sheets: state.sheets,
      updatedAt: Date.now(),
    };
    try {
      const next = [...documentsRef.current.filter((item) => item.id !== state.activeId), record];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next.map((item) => ({
        ...item,
        sheets: workbookInputSheets(item.sheets),
      }))));
    } catch {
      // The on-screen save status reports quota errors; unmount still attempts a final flush.
    }
  }, []);

  function persist(id = activeId, title = name, data = sheets, manual = false) {
    const record: WorkbookFile = { id, name: title.trim() || 'Untitled spreadsheet', sheets: data, updatedAt: Date.now() };
    const next = [...documentsRef.current.filter((item) => item.id !== id), record]
      .sort((a, b) => b.updatedAt - a.updatedAt);
    const revision = saveRevision.current;
    setAutomaticStorageState('saving');
    if (manual) setManualSaveState('saving');
    setError('');
    documentsRef.current = next;
    setDocuments(next);
    try {
      window.setTimeout(() => {
        if (revision !== saveRevision.current) return;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next.map((item) => ({
            ...item,
            sheets: workbookInputSheets(item.sheets),
          }))));
          if (revision === saveRevision.current) {
            setAutomaticStorageState('current');
            if (manual) setManualSaveState('saved');
            setError('');
          }
        } catch {
          if (revision === saveRevision.current) {
            setAutomaticStorageState('failed');
            if (manual) setManualSaveState('failed');
            setError('This workbook could not be saved. The browser may be out of storage space.');
          }
        }
      }, manual ? 50 : 0);
    } catch {
      setAutomaticStorageState('failed');
      if (manual) setManualSaveState('failed');
      setError('This workbook could not be saved. The browser may be out of storage space.');
    }
  }

  function flushForBackup() {
    const state = latest.current;
    const record: WorkbookFile = {
      id: state.activeId,
      name: state.name.trim() || 'Untitled spreadsheet',
      sheets: state.sheets,
      updatedAt: Date.now(),
    };
    const next = [...documentsRef.current.filter((item) => item.id !== state.activeId), record]
      .sort((a, b) => b.updatedAt - a.updatedAt);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next.map((item) => ({
        ...item,
        sheets: workbookInputSheets(item.sheets),
      }))));
      documentsRef.current = next;
      setDocuments(next);
      setAutomaticStorageState('current');
      setError('');
    } catch {
      setAutomaticStorageState('failed');
      setError('This workbook could not be saved before backup. The browser may be out of storage space.');
      throw new Error('Spreadsheet changes could not be saved before backup. Free browser storage space and try again.');
    }
  }

  useEffect(() => {
    const unregisterFlusher = registerBackupFlusher('spreadsheet', flushForBackup);
    const onRestored = () => {
      const state = latest.current;
      const stored = readWorkbooks().filter((item) => item.id !== state.activeId);
      const active: WorkbookFile = {
        id: state.activeId,
        name: state.name.trim() || 'Untitled spreadsheet',
        sheets: state.sheets,
        updatedAt: Date.now(),
      };
      const next = [...stored, active].sort((a, b) => b.updatedAt - a.updatedAt);
      documentsRef.current = next;
      setDocuments(next);
    };
    window.addEventListener('nthuse-backup-restored', onRestored);
    return () => {
      window.removeEventListener('nthuse-backup-restored', onRestored);
      unregisterFlusher();
    };
  }, []);

  useEffect(() => {
    setAutomaticStorageState('saving');
    setError('');
    const timer = window.setTimeout(() => persist(), 500);
    return () => window.clearTimeout(timer);
  }, [activeId, name, sheets]);

  function openWorkbook(id: string) {
    const selected = documents.find((item) => item.id === id);
    if (!selected) return;
    persist();
    markPendingSave();
    setActiveId(selected.id);
    setName(selected.name);
    setSheets(workbookInputSheets(selected.sheets));
    setWorkbookKey((value) => value + 1);
    setError('');
  }

  function makeWorkbook() {
    persist();
    markPendingSave();
    const file = createWorkbook(`Spreadsheet ${documents.length + 1}`);
    setDocuments((current) => [file, ...current]);
    setActiveId(file.id);
    setName(file.name);
    setSheets(file.sheets);
    setWorkbookKey((value) => value + 1);
    setError('');
  }

  const updateSheets = useCallback((data: Sheet[]) => {
    markPendingSave();
    setSheets(data);
  }, [markPendingSave]);

  async function importFile(file?: File) {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.csv')) {
      setError('Choose an .xlsx or .csv spreadsheet file.');
      if (importRef.current) importRef.current.value = '';
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      setError('This file is larger than 20 MB. Split it into smaller files and try again.');
      if (importRef.current) importRef.current.value = '';
      return;
    }
    try {
      setError('');
      await transformExcelToFortune(file, (data: Sheet[]) => {
        markPendingSave();
        setSheets(data);
      }, setWorkbookKey, sheetRef);
      markPendingSave();
      setName(file.name.replace(/\.(xlsx|csv)$/i, '') || 'Imported spreadsheet');
    } catch (caught) {
      setError(caught instanceof Error ? `Could not import this file: ${caught.message}` : 'Could not import this file.');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  }

  async function exportFile(format: 'xlsx' | 'csv', action: 'download' | 'share' = 'download') {
    try {
      setError('');
      setTransferState('working');
      setTransferMessage(action === 'share' ? 'Preparing a shareable copy…' : 'Preparing the download…');
      const fileType = (format === 'csv' ? 'csv' : 'xlsx') as IFileType;
      if (action === 'share') {
        const blob = await transformFortuneToExcel(sheetRef, fileType, false);
        const baseName = (name.trim() || 'Spreadsheet').replace(/[<>:"/\\|?*]/g, '_');
        const mimeType = format === 'csv'
          ? 'text/csv;charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        const file = new File([blob], `${baseName}.${format}`, { type: mimeType });
        if (navigator.share && navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: baseName });
          setTransferMessage('The copy was shared. Your editable workbook remains in Nthuse browser storage.');
        } else {
          await transformFortuneToExcel(sheetRef, fileType, true);
          setTransferMessage('Sharing is unavailable here, so a download was started. Check your browser downloads.');
        }
      } else {
        await transformFortuneToExcel(sheetRef, fileType, true);
        setTransferMessage('The browser download was started. Find the copy in your browser downloads.');
      }
      setTransferState('done');
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') {
        setTransferState('idle');
        setTransferMessage('Sharing was cancelled. Your internal workbook is unchanged.');
        return;
      }
      setTransferState('failed');
      const message = caught instanceof Error ? caught.message : 'Could not create the spreadsheet copy.';
      setTransferMessage(`Could not create the spreadsheet copy: ${message}`);
      setError(`Could not export this file: ${message}`);
    }
  }

  return (
    <div className="spreadsheet-workspace">
      <div className="spreadsheet-toolbar">
        <label className="workbook-name-label">
          <span className="visually-hidden">Spreadsheet name</span>
          <input aria-label="Spreadsheet name" value={name} onChange={(event) => {
            markPendingSave();
            setName(event.currentTarget.value);
          }} />
        </label>
        <select aria-label="Open a saved spreadsheet" value={activeId} onChange={(event) => openWorkbook(event.currentTarget.value)}>
          {documents.map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}
        </select>
        <button type="button" onClick={makeWorkbook}>New</button>
        <button type="button" onClick={() => importRef.current?.click()}>Import</button>
        <button type="button" data-testid="manual-save" onClick={() => persist(activeId, name, sheets, true)}>
          Save
        </button>
        <div className="file-actions" aria-label="Download or share a copy">
          <button type="button" onClick={() => void exportFile('xlsx')}>Download .xlsx</button>
          <button type="button" onClick={() => void exportFile('csv')}>Download .csv</button>
          <button type="button" onClick={() => void exportFile('xlsx', 'share')}>Share</button>
        </div>
        <div className="save-details" role="status" aria-live="polite">
          <span className="automatic-save-label" data-testid="automatic-save-state" data-save-state={automaticStorageState}>
            <span className="automatic-save-desktop" aria-hidden="true">
              Automatic storage: {automaticStorageState === 'saving' ? 'Saving…' : automaticStorageState === 'current' ? 'Changes stored automatically' : 'Automatic storage failed'}
            </span>
            <span className="automatic-save-mobile" aria-hidden="true">
              {automaticStorageState === 'saving' ? 'Saving…' : automaticStorageState === 'current' ? 'Saved' : 'Save failed'}
            </span>
            <span className="visually-hidden">
              Automatic storage: {automaticStorageState === 'saving' ? 'Saving changes to this device' : automaticStorageState === 'current' ? 'Changes stored automatically' : 'Automatic storage failed'}
            </span>
          </span>
          <strong className="manual-save-label" data-testid="manual-save-state" data-save-state={manualSaveState}>
            {manualSaveState === 'saving' ? 'Saving…' : manualSaveState === 'saved' ? 'Saved' : manualSaveState === 'failed' ? 'Save failed' : 'Not saved manually'}
          </strong>
          <span>Workbook: <strong data-testid="saved-workbook-name">{name.trim() || 'Untitled spreadsheet'}</strong></span>
          <span>Location: <strong data-testid="save-location">This device → Nthuse → Spreadsheets</strong></span>
          <span className="save-reopen-hint">Stored locally in Nthuse browser storage. Reopen it from “Open a saved spreadsheet”.</span>
        </div>
        {(transferMessage || error) && (
          <div className={`spreadsheet-feedback transfer-${transferState}`} role={error ? 'alert' : 'status'} aria-live="polite">
            {error || transferMessage}
          </div>
        )}
      </div>
      <input
        ref={importRef}
        className="visually-hidden"
        type="file"
        accept=".xlsx,.csv"
        onChange={(event) => void importFile(event.currentTarget.files?.[0])}
      />
      <FortuneExcelHelper setKey={setWorkbookKey} setSheets={setSheets} sheetRef={sheetRef} />
      <div ref={workbookContainerRef} className="fortune-workbook" aria-label="Spreadsheet editor">
        <Workbook
          key={workbookKey}
          data={sheets}
          lang="en"
          ref={sheetRef}
          onChange={updateSheets}
          customToolbarItems={toolbarItems}
        />
      </div>
    </div>
  );
}

export function mountSpreadsheet(target: HTMLElement): () => void {
  const root: Root = createRoot(target);
  root.render(<WorkbookWorkspace />);
  return () => root.unmount();
}
