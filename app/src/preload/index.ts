// The only bridge between the page and Node/Electron. The page sees window.api, nothing else.

import { contextBridge, ipcRenderer } from 'electron'
import type { StageApi } from '../core/api'

const api: StageApi = {
  appVersion: () => ipcRenderer.invoke('app:version'),
  locale: () => ipcRenderer.invoke('app:locale'),
  loadCatalogs: () => ipcRenderer.invoke('catalogs:load'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  saveProject: (text, path) => ipcRenderer.invoke('project:save', text, path),
  openProject: () => ipcRenderer.invoke('project:open'),
  saveMvr: (data, name) => ipcRenderer.invoke('mvr:save', data, name),
  saveCsv: (text, name) => ipcRenderer.invoke('csv:save', text, name),
  openGdtf: () => ipcRenderer.invoke('gdtf:open')
}

contextBridge.exposeInMainWorld('api', api)
