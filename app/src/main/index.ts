import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { join, resolve } from 'path'

// Catalogue data lives in the repository's data/ folder, next to app/.
const DATA_DIR = resolve(app.getAppPath(), '..', 'data')

// `electron . --smoke`: hidden window, scripted test run, results in smoke-out/
const SMOKE = process.argv.includes('--smoke')
const SMOKE_DIR = resolve(app.getAppPath(), 'smoke-out')

let win: BrowserWindow | null = null

function createWindow(): void {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    show: !SMOKE,
    title: 'StageForge – prototype',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      offscreen: SMOKE
    }
  })
  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  if (SMOKE) win.webContents.once('did-finish-load', () => void runSmoke())
}

ipcMain.handle('catalog:load', async (_e, system: string) => {
  if (!/^[a-z0-9_]+$/.test(system)) throw new Error('invalid catalogue name')
  const text = await readFile(join(DATA_DIR, 'trusses', `${system}.json`), 'utf-8')
  return JSON.parse(text)
})

async function askSavePath(name: string, ext: string, label: string): Promise<string | null> {
  if (SMOKE) {
    await mkdir(SMOKE_DIR, { recursive: true })
    return join(SMOKE_DIR, `${name}.${ext}`)
  }
  const r = await dialog.showSaveDialog(win!, {
    defaultPath: `${name}.${ext}`,
    filters: [{ name: label, extensions: [ext] }]
  })
  return r.canceled || !r.filePath ? null : r.filePath
}

ipcMain.handle('project:save', async (_e, text: string) => {
  const path = await askSavePath('project', 'json', 'StageForge project')
  if (path) await writeFile(path, text, 'utf-8')
  return path
})

ipcMain.handle('project:open', async () => {
  let path: string
  if (SMOKE) {
    path = join(SMOKE_DIR, 'project.json')
  } else {
    const r = await dialog.showOpenDialog(win!, {
      properties: ['openFile'],
      filters: [{ name: 'StageForge project', extensions: ['json'] }]
    })
    if (r.canceled || !r.filePaths[0]) return null
    path = r.filePaths[0]
  }
  return { path, text: await readFile(path, 'utf-8') }
})

ipcMain.handle('mvr:save', async (_e, data: Uint8Array) => {
  const path = await askSavePath('rig', 'mvr', 'My Virtual Rig')
  if (path) await writeFile(path, Buffer.from(data))
  return path
})

async function runSmoke(): Promise<void> {
  let code = 0
  try {
    const result = await win!.webContents.executeJavaScript('window.__smoke()')
    await mkdir(SMOKE_DIR, { recursive: true })
    await writeFile(join(SMOKE_DIR, 'result.json'), JSON.stringify(result, null, 2))
    const image = await win!.webContents.capturePage()
    await writeFile(join(SMOKE_DIR, 'screenshot.png'), image.toPNG())
    console.log('SMOKE', JSON.stringify(result))
    if (!result.ok) code = 1
  } catch (e) {
    console.error('SMOKE FAILED', e)
    code = 1
  }
  app.exit(code)
}

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
