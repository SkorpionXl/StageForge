// Electron main process: window, menu, file dialogs, catalogues, settings.
// `electron . --smoke` runs a scripted check in a hidden window (see renderer/src/smoke.ts).

import { app, BrowserWindow, dialog, ipcMain, Menu, shell, type MenuItemConstructorOptions } from 'electron'
import { rmSync } from 'fs'
import { mkdir, readFile, stat, writeFile } from 'fs/promises'
import { basename, join, resolve } from 'path'
import type { BinaryFile, OpenedFile } from '../core/api'
import { detectLanguage, setLanguage, t, type MessageKey } from '../core/i18n'
import { loadCatalogs } from './catalogs'
import { readSettings, writeSettings } from './settings'

const SMOKE = process.argv.includes('--smoke')
const SMOKE_DIR = resolve(
  process.env.STAGEFORGE_SMOKE_DIR ?? (app.isPackaged ? 'smoke-out' : join(app.getAppPath(), 'smoke-out'))
)
const DATA_DIR = app.isPackaged ? join(process.resourcesPath, 'data') : resolve(app.getAppPath(), '..', 'data')

// smoke runs start clean and never touch the real user settings
if (SMOKE) {
  rmSync(SMOKE_DIR, { recursive: true, force: true })
  app.setPath('userData', join(SMOKE_DIR, 'userData'))
}

let win: BrowserWindow | null = null
const MAX_GDTF_BYTES = 100 * 1024 * 1024
/** Paths the user picked in a dialog (or opened) – the renderer may only write to these directly. */
const knownPaths = new Set<string>()

function createWindow(): void {
  const w = new BrowserWindow({
    width: 1400,
    height: 900,
    show: false,
    backgroundColor: '#1e2227',
    title: 'StageForge',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      offscreen: SMOKE
    }
  })
  win = w
  w.once('ready-to-show', () => {
    if (!SMOKE) w.show()
  })
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  w.webContents.on('will-navigate', (e) => e.preventDefault())
  // the page blocks closing while there are unsaved changes – ask the user
  w.webContents.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(w, {
      type: 'question',
      buttons: [t('dialog.discard'), t('dialog.cancel')],
      defaultId: 1,
      cancelId: 1,
      message: t('status.discard')
    })
    if (choice === 0) e.preventDefault() // ignore the block and close
  })
  if (process.env.ELECTRON_RENDERER_URL) void w.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void w.loadFile(join(__dirname, '../renderer/index.html'))
  if (SMOKE) w.webContents.once('did-finish-load', () => void runSmoke(w))
}

function buildMenu(): void {
  const label = (key: MessageKey): string => t(key)
  const dev = !app.isPackaged
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    { label: label('menu.file'), submenu: [{ role: 'quit', label: label('menu.quit') }] },
    {
      // no undo/redo roles here: Ctrl+Z / Ctrl+Y belong to the app's own history
      label: label('menu.edit'),
      submenu: [
        { role: 'cut', label: label('menu.cut') },
        { role: 'copy', label: label('menu.copy') },
        { role: 'paste', label: label('menu.paste') },
        { role: 'selectAll', label: label('menu.selectAll') }
      ]
    },
    {
      label: label('menu.view'),
      submenu: [
        ...(dev
          ? [
              { role: 'reload' as const, label: label('menu.reload') },
              { role: 'toggleDevTools' as const, label: label('menu.devTools') }
            ]
          : []),
        { role: 'togglefullscreen', label: label('menu.fullscreen') }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

async function askSavePath(name: string, ext: string, filterKey: MessageKey): Promise<string | null> {
  if (SMOKE) {
    await mkdir(SMOKE_DIR, { recursive: true })
    return join(SMOKE_DIR, name)
  }
  if (!win) return null
  const r = await dialog.showSaveDialog(win, {
    defaultPath: name,
    filters: [{ name: t(filterKey), extensions: [ext] }]
  })
  if (r.canceled || !r.filePath) return null
  const path = r.filePath.endsWith(`.${ext}`) ? r.filePath : `${r.filePath}.${ext}`
  knownPaths.add(path)
  return path
}

const isString = (v: unknown): v is string => typeof v === 'string'

function registerIpc(): void {
  ipcMain.handle('app:version', () => app.getVersion())
  ipcMain.handle('app:locale', () => app.getLocale())
  ipcMain.handle('catalogs:load', () => loadCatalogs(DATA_DIR))
  ipcMain.handle('settings:get', () => readSettings(app.getPath('userData')))
  ipcMain.handle('settings:set', (_e, patch: unknown) => {
    const p = typeof patch === 'object' && patch !== null ? (patch as { safetyNoticeShown?: unknown }) : {}
    return writeSettings(app.getPath('userData'), { safetyNoticeShown: p.safetyNoticeShown === true })
  })

  ipcMain.handle('project:save', async (_e, text: unknown, path: unknown) => {
    if (!isString(text)) throw new Error('invalid project text')
    const target =
      isString(path) && knownPaths.has(path) ? path : await askSavePath('project.json', 'json', 'file.project')
    if (target) await writeFile(target, text, 'utf-8')
    return target
  })

  ipcMain.handle('project:open', async (): Promise<OpenedFile | null> => {
    let path: string
    if (SMOKE) {
      path = join(SMOKE_DIR, 'project.json')
    } else {
      if (!win) return null
      const r = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: t('file.project'), extensions: ['json'] }]
      })
      const first = r.filePaths[0]
      if (r.canceled || !first) return null
      path = first
    }
    knownPaths.add(path)
    return { path, text: await readFile(path, 'utf-8') }
  })

  ipcMain.handle('mvr:save', async (_e, data: unknown, name: unknown) => {
    if (!(data instanceof Uint8Array)) throw new Error('invalid MVR data')
    const path = await askSavePath(isString(name) ? basename(name) : 'rig.mvr', 'mvr', 'file.mvr')
    if (path) await writeFile(path, data)
    return path
  })

  ipcMain.handle('gdtf:open', async (): Promise<BinaryFile[]> => {
    if (SMOKE || !win) return [] // the smoke test loads its GDTF directly
    const r = await dialog.showOpenDialog(win, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: t('file.gdtf'), extensions: ['gdtf'] }]
    })
    if (r.canceled) return []
    const files: BinaryFile[] = []
    for (const path of r.filePaths) {
      if ((await stat(path)).size > MAX_GDTF_BYTES) throw new Error(`${basename(path)} is larger than 100 MB`)
      files.push({ file: basename(path), data: new Uint8Array(await readFile(path)) })
    }
    return files
  })

  ipcMain.handle('csv:save', async (_e, text: unknown, name: unknown) => {
    if (!isString(text)) throw new Error('invalid CSV text')
    const path = await askSavePath(isString(name) ? basename(name) : 'parts.csv', 'csv', 'file.csv')
    if (path) await writeFile(path, text, 'utf-8')
    return path
  })
}

async function runSmoke(w: BrowserWindow): Promise<void> {
  let code = 1
  try {
    const result: unknown = await w.webContents.executeJavaScript('window.__smoke()')
    await mkdir(SMOKE_DIR, { recursive: true })
    await writeFile(join(SMOKE_DIR, 'result.json'), JSON.stringify(result, null, 2))
    const image = await w.webContents.capturePage()
    await writeFile(join(SMOKE_DIR, 'screenshot.png'), image.toPNG())
    process.stdout.write(`SMOKE ${JSON.stringify(result)}\n`)
    if (typeof result === 'object' && result !== null && (result as { ok?: unknown }).ok === true) code = 0
  } catch (e) {
    console.error('SMOKE FAILED', e)
  }
  app.exit(code)
}

void app.whenReady().then(() => {
  setLanguage(detectLanguage(app.getLocale()))
  buildMenu()
  registerIpc()
  createWindow()
})

app.on('window-all-closed', () => app.quit())
