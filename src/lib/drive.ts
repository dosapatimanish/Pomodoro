import type { DriveStore } from './sync'
import type { SessionRecord } from './types'

export const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim()
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const FOLDER = 'Pomodoro'
const DATA = 'pomodoro-data.json'
const REPORT = 'pomodoro-report.csv'

export class AuthError extends Error {}
export class NetworkError extends Error {}

interface TokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
}
interface TokenClient {
  requestAccessToken(o?: { prompt?: string }): void
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(c: {
            client_id: string
            scope: string
            callback: (r: TokenResponse) => void
            error_callback?: (e: { type: string }) => void
          }): TokenClient
          revoke(token: string, done?: () => void): void
        }
      }
    }
  }
}

/** Access token lives in this module's memory only. Never in Redux or storage. */
let token: string | null = null
let expiresAt = 0

export const hasToken = () => !!token && Date.now() < expiresAt

let gis: Promise<void> | null = null
function loadGis(): Promise<void> {
  gis ??= new Promise((resolve, reject) => {
    if (window.google?.accounts) return resolve()
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      gis = null
      reject(new NetworkError('Could not load Google sign-in. Check your connection.'))
    }
    document.head.appendChild(s)
  })
  return gis
}

/** Must be called from a click. Opens the Google sign-in popup. */
export async function connect(): Promise<void> {
  if (!CLIENT_ID) throw new Error('No Google client ID is set.')
  await loadGis()
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.access_token) {
          token = r.access_token
          expiresAt = Date.now() + (r.expires_in ?? 3600) * 1000 - 60_000
          resolve()
        } else reject(new Error(r.error ?? 'Sign-in failed.'))
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Sign-in was closed.' : `Sign-in failed (${e.type}).`)),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

/** Forget the token. Files in Drive stay in place. */
export function disconnect() {
  const t = token
  token = null
  expiresAt = 0
  folderId = null
  if (t) window.google?.accounts.oauth2.revoke(t)
}

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  if (!hasToken()) throw new AuthError('Google access expired.')
  let res: Response
  try {
    res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
  } catch {
    throw new NetworkError('No connection to Google Drive.')
  }
  if (res.status === 401) {
    token = null
    throw new AuthError('Google access expired.')
  }
  if (!res.ok) throw new Error(`Google Drive returned ${res.status}.`)
  return res
}

const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
let folderId: string | null = null

async function find(name: string, parent?: string): Promise<string | null> {
  const q = [`name='${name}'`, 'trashed=false', parent ? `'${parent}' in parents` : "mimeType='application/vnd.google-apps.folder'"].join(' and ')
  const res = await call(`${API}?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive`)
  const j = (await res.json()) as { files: { id: string }[] }
  return j.files[0]?.id ?? null
}

async function folder(): Promise<string> {
  if (folderId) return folderId
  folderId = await find(FOLDER)
  if (!folderId) {
    const res = await call(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }),
    })
    folderId = ((await res.json()) as { id: string }).id
  }
  return folderId
}

async function put(name: string, mime: string, body: string) {
  const parent = await folder()
  const id = await find(name, parent)
  if (id) {
    await call(`${UPLOAD}/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': mime }, body })
    return
  }
  const b = 'pomodoro_boundary'
  const multipart =
    `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name, parents: [parent] })}\r\n` +
    `--${b}\r\nContent-Type: ${mime}\r\n\r\n${body}\r\n--${b}--`
  await call(`${UPLOAD}?uploadType=multipart`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${b}` },
    body: multipart,
  })
}

/** Email of the signed-in Google account. Empty string if it cannot be read. */
export async function accountEmail(): Promise<string> {
  try {
    const res = await call('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')
    return ((await res.json()) as { user?: { emailAddress?: string } }).user?.emailAddress ?? ''
  } catch {
    return ''
  }
}

export const realDrive: DriveStore = {
  async readData() {
    const parent = await folder()
    const id = await find(DATA, parent)
    if (!id) return []
    const res = await call(`${API}/${id}?alt=media`)
    const j = (await res.json()) as { sessions?: SessionRecord[] }
    return Array.isArray(j.sessions) ? j.sessions : []
  },
  writeData: (items) => put(DATA, 'application/json', JSON.stringify({ version: 1, sessions: items })),
  writeReport: (csv) => put(REPORT, 'text/csv', csv),
}
