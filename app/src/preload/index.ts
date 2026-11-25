import { contextBridge, ipcRenderer } from 'electron'
import type { StageApi } from '../shared/api'

const api: StageApi = {
  loadCatalog: (system) => ipcRenderer.invoke('catalog:load', system),
  saveProject: (text) => ipcRenderer.invoke('project:save', text),
  openProject: () => ipcRenderer.invoke('project:open'),
  saveMvr: (data) => ipcRenderer.invoke('mvr:save', data)
}

contextBridge.exposeInMainWorld('api', api)
