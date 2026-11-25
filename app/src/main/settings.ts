// Small per-user settings file (settings.json in Electron's userData folder).

import { mkdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { Settings } from '../core/api'

const DEFAULTS: Settings = { safetyNoticeShown: false }

export async function readSettings(dir: string): Promise<Settings> {
  try {
    const data: unknown = JSON.parse(await readFile(join(dir, 'settings.json'), 'utf-8'))
    const shown = typeof data === 'object' && data !== null && (data as Settings).safetyNoticeShown === true
    return { ...DEFAULTS, safetyNoticeShown: shown }
  } catch {
    return { ...DEFAULTS }
  }
}

export async function writeSettings(dir: string, patch: Partial<Settings>): Promise<void> {
  const next: Settings = { ...(await readSettings(dir)), ...patch }
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'settings.json'), JSON.stringify(next, null, 2))
}
