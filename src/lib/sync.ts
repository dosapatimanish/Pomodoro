import type { SessionRecord } from './types'

/** Merge by session ID. The latest edit wins; deletions are tombstones so they never come back. */
export function mergeRecords(local: SessionRecord[], remote: SessionRecord[]): SessionRecord[] {
  const out = new Map<string, SessionRecord>()
  for (const r of local) out.set(r.id, r)
  for (const r of remote) {
    const cur = out.get(r.id)
    if (!cur || r.updatedAt > cur.updatedAt) out.set(r.id, r)
    else if (r.updatedAt === cur.updatedAt && r.deleted && !cur.deleted) out.set(r.id, r)
  }
  return [...out.values()].sort((a, b) => b.startedAt - a.startedAt)
}

export const sameRecords = (a: SessionRecord[], b: SessionRecord[]) => {
  if (a.length !== b.length) return false
  const m = new Map(a.map((r) => [r.id, r]))
  return b.every((r) => {
    const x = m.get(r.id)
    return x && x.updatedAt === r.updatedAt && !!x.deleted === !!r.deleted
  })
}

/** Minimal Drive surface so the sync logic can be tested against a fake. */
export interface DriveStore {
  readData(): Promise<SessionRecord[]>
  writeData(items: SessionRecord[]): Promise<void>
  writeReport(csv: string): Promise<void>
}

import { toCsv } from './csv'

/** Pull the remote history, merge it with the local one, and push the result back. */
export async function syncWith(store: DriveStore, local: SessionRecord[]): Promise<SessionRecord[]> {
  const remote = await store.readData()
  const merged = mergeRecords(local, remote)
  await store.writeData(merged)
  await store.writeReport(toCsv(merged))
  return merged
}
