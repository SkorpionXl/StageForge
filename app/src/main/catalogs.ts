// Reads data/trusses/*.json and data/platforms/*.json and checks them (no Electron here, testable).

import { readdir, readFile } from 'fs/promises'
import { join } from 'path'
import type { CatalogResult } from '../core/api'
import type { CatalogCategory, CatalogFile } from '../core/catalog'
import { buildCatalogs, CatalogError } from '../core/catalogCheck'

const FOLDERS: [string, CatalogCategory][] = [
  ['trusses', 'truss'],
  ['platforms', 'platform']
]

export async function readCatalogFiles(dataDir: string): Promise<{ files: CatalogFile[]; problems: string[] }> {
  const files: CatalogFile[] = []
  const problems: string[] = []
  for (const [folder, category] of FOLDERS) {
    let names: string[]
    try {
      names = (await readdir(join(dataDir, folder))).filter((n) => n.endsWith('.json')).sort()
    } catch {
      problems.push(`${folder}/: folder not found in ${dataDir}`)
      continue
    }
    for (const name of names) {
      const file = `${folder}/${name}`
      try {
        files.push({ category, file, json: JSON.parse(await readFile(join(dataDir, folder, name), 'utf-8')) })
      } catch (e) {
        problems.push(`${file}: cannot read (${e instanceof Error ? e.message : String(e)})`)
      }
    }
  }
  return { files, problems }
}

export async function loadCatalogs(dataDir: string): Promise<CatalogResult> {
  const { files, problems } = await readCatalogFiles(dataDir)
  if (problems.length) return { ok: false, problems }
  try {
    return { ok: true, catalogs: buildCatalogs(files) }
  } catch (e) {
    if (e instanceof CatalogError) return { ok: false, problems: e.problems }
    throw e
  }
}
