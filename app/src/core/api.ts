// Contract between the renderer and the main process (implemented in the preload script).
// Types only – no logic here.

import type { Catalogs } from './catalog'

export type CatalogResult = { ok: true; catalogs: Catalogs } | { ok: false; problems: string[] }

export interface Settings {
  safetyNoticeShown: boolean
}

export interface OpenedFile {
  path: string
  text: string
}

export interface BinaryFile {
  /** file name without folders */
  file: string
  data: Uint8Array
}

export interface StageApi {
  appVersion(): Promise<string>
  locale(): Promise<string>
  loadCatalogs(): Promise<CatalogResult>
  getSettings(): Promise<Settings>
  setSettings(patch: Partial<Settings>): Promise<void>
  /** Writes to `path`, or asks for a path when it is null. Returns the path or null (cancelled). */
  saveProject(text: string, path: string | null): Promise<string | null>
  openProject(): Promise<OpenedFile | null>
  saveMvr(data: Uint8Array, suggestedName: string): Promise<string | null>
  saveCsv(text: string, suggestedName: string): Promise<string | null>
  /** Lets the user pick one or more .gdtf files; empty when cancelled. */
  openGdtf(): Promise<BinaryFile[]>
}
