import { readFileSync } from 'fs'
import { resolve } from 'path'
import type { CatalogFile, Catalogs } from '../src/core/catalog'
import { buildCatalogs } from '../src/core/catalogCheck'
import { readCatalogFiles } from '../src/main/catalogs'

export const DATA_DIR = resolve(__dirname, '../../data')

export async function realCatalogs(): Promise<Catalogs> {
  const { files, problems } = await readCatalogFiles(DATA_DIR)
  if (problems.length) throw new Error(problems.join('\n'))
  return buildCatalogs(files)
}

/** A data file as parsed JSON (deep copy, safe to modify in a test). */
export function dataJson(file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(resolve(DATA_DIR, file), 'utf-8')) as Record<string, unknown>
}

export function file(category: CatalogFile['category'], name: string, json: unknown): CatalogFile {
  return { category, file: name, json }
}
