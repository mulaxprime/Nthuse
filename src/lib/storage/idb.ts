// The two-call IndexedDB wrapper both stores here need: one object store per database,
// opened per operation and closed again. No versioning beyond the first schema — a
// store that ever needs a second one gets its own database name instead.

export function openDb(name: string, store: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function idbRequest<T>(
  db: IDBDatabase, store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const req = run(transaction.objectStore(store));
    let result: T;
    let settled = false;
    req.onsuccess = () => { result = req.result as T; };
    req.onerror = () => {
      if (settled) return;
      settled = true;
      reject(req.error ?? new Error('IndexedDB request failed.'));
    };
    transaction.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve(result!);
    };
    transaction.onerror = () => {
      if (settled) return;
      settled = true;
      reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
    };
    transaction.onabort = () => {
      if (settled) return;
      settled = true;
      reject(transaction.error ?? new Error('IndexedDB transaction was aborted.'));
    };
  });
}
