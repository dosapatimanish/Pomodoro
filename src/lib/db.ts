import type { SessionRecord } from './types'

const DB = 'pomodoro'
const STORE = 'sessions'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const r = run(t.objectStore(STORE))
    t.oncomplete = () => {
      db.close()
      resolve(r ? r.result : undefined)
    }
    t.onerror = t.onabort = () => {
      db.close()
      reject(t.error)
    }
  })
}

export const loadAll = async (): Promise<SessionRecord[]> => ((await tx('readonly', (s) => s.getAll())) as SessionRecord[]) ?? []

export const saveMany = async (items: SessionRecord[]) => {
  await tx('readwrite', (s) => {
    for (const r of items) s.put(r)
  })
}

export const clearAllRecords = async () => {
  await tx('readwrite', (s) => {
    s.clear()
  })
}
