// Renderer entry: language, catalogues, first-start safety notice, then the app.

import type { StageApi } from '../../core/api'
import { detectLanguage, setLanguage, t } from '../../core/i18n'
import { App } from './app'
import { showMessage } from './dialogs'
import { byId, h } from './dom'
import { GeometryCache } from './meshes'
import { runSmoke, type SmokeContext } from './smoke'
import { applyStaticTexts, Ui } from './ui'
import { View } from './view'
import './style.css'

declare global {
  interface Window {
    api: StageApi
    __smoke?: () => Promise<unknown>
  }
}

async function start(): Promise<SmokeContext | null> {
  const api = window.api
  setLanguage(detectLanguage(await api.locale()))
  document.documentElement.lang = detectLanguage(await api.locale())
  applyStaticTexts()

  const result = await api.loadCatalogs()
  if (!result.ok) {
    byId('overlay', HTMLElement).replaceChildren(
      h('h2', { text: t('catalog.errorTitle') }),
      h('ul', {}, result.problems.map((p) => h('li', { text: p })))
    )
    byId('overlay', HTMLElement).hidden = false
    return null
  }

  const geometries = new GeometryCache(result.catalogs)
  const app = new App(result.catalogs, geometries, {
    api,
    version: await api.appVersion(),
    confirm: (message) => window.confirm(message)
  })
  const view = new View(byId('viewport', HTMLElement), geometries, {
    pick: (uuid) => app.select(uuid),
    dragStart: (uuid) => app.beginDrag(uuid),
    drag: (uuid, x, y) => app.dragTo(uuid, x, y),
    dragEnd: () => app.endDrag()
  })
  const ui = new Ui(app, view)
  window.addEventListener('beforeunload', (e) => {
    if (app.history.dirty) e.preventDefault() // main process asks before closing
  })

  const settings = await api.getSettings()
  const notice = settings.safetyNoticeShown
    ? Promise.resolve()
    : showMessage(t('safety.title'), t('safety.long')).then(() => api.setSettings({ safetyNoticeShown: true }))
  return { app, view, ui, api, geometries, notice }
}

const ready = start()

window.__smoke = async () => {
  const ctx = await ready
  if (!ctx) return { ok: false, checks: { 'catalogues load': false } }
  return runSmoke(ctx)
}
