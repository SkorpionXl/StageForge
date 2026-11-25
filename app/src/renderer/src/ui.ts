// Draws the sidebar, inspector, toolbar and status from the app state and wires up input.

import { findPart, isUnverified, straightParts, trussSystems } from '../../core/catalog'
import { formatNumber, t, type MessageKey } from '../../core/i18n'
import { displayName, resolveTruss } from '../../core/model'
import type { App } from './app'
import { isDialogOpen, showExportDialog } from './dialogs'
import { byId, h } from './dom'
import type { View } from './view'

/** Fills every element with data-i18n / data-i18n-placeholder from the dictionary. */
export function applyStaticTexts(): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n as MessageKey)
  }
  for (const el of document.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]')) {
    el.placeholder = t(el.dataset.i18nPlaceholder as MessageKey)
  }
}

export class Ui {
  private shownSystem = ''
  private readonly fields = {
    name: byId('f-name', HTMLInputElement),
    position: byId('f-position', HTMLInputElement),
    x: byId('f-x', HTMLInputElement),
    y: byId('f-y', HTMLInputElement),
    z: byId('f-z', HTMLInputElement)
  }

  constructor(
    private readonly app: App,
    private readonly view: View
  ) {
    this.buildSystemSelect()
    this.bindButtons()
    this.bindFields()
    this.bindKeys()
    app.onChange = () => this.render()
    this.render()
  }

  private buildSystemSelect(): void {
    const select = byId('system', HTMLSelectElement)
    for (const key of trussSystems(this.app.catalogs)) {
      const c = this.app.catalogs.trusses[key]
      const option = h('option', { text: `${c.manufacturer} ${key}`, title: c.description })
      option.value = key
      select.append(option)
    }
    select.value = this.app.system
    select.onchange = () => this.app.setSystem(select.value)
  }

  private bindButtons(): void {
    const app = this.app
    const run = (fn: () => Promise<unknown>): void => void fn().catch((e: unknown) => app.error(e))
    const click = (id: string, fn: () => void): void => {
      byId(id, HTMLButtonElement).onclick = fn
    }
    click('btn-new', () => app.newProject())
    click('btn-open', () => run(() => app.open()))
    click('btn-save', () => run(() => app.save()))
    click('btn-save-as', () => run(() => app.save(true)))
    click('btn-undo', () => app.undo())
    click('btn-redo', () => app.redo())
    click('btn-fit', () => this.view.fit())
    click('btn-mvr', () => run(() => this.exportMvr()))
    click('btn-bom', () => run(() => app.exportBom()))
    click('btn-turn', () => app.turn())
    click('btn-tilt', () => app.tilt())
    click('btn-roll', () => app.roll())
    click('btn-delete', () => app.remove())
  }

  async exportMvr(): Promise<string | null> {
    if (!this.app.doc.items.length) return this.app.exportMvr('B') // reports "nothing to export"
    const convention = await showExportDialog(this.app.unverifiedUses())
    return convention ? this.app.exportMvr(convention) : null
  }

  private bindFields(): void {
    const f = this.fields
    const number = (input: HTMLInputElement, key: 'x' | 'y' | 'z'): void => {
      input.onchange = () => {
        const v = Number(input.value)
        if (input.value.trim() !== '' && Number.isFinite(v)) this.app.setField({ [key]: Math.round(v) })
        else this.render()
      }
    }
    number(f.x, 'x')
    number(f.y, 'y')
    number(f.z, 'z')
    f.name.onchange = () => this.app.setField({ name: f.name.value.trim() })
    f.position.onchange = () => this.app.setField({ position: f.position.value.trim() })
  }

  private bindKeys(): void {
    window.addEventListener('keydown', (e) => {
      if (isDialogOpen()) return
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement
      const ctrl = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const app = this.app
      const run = (fn: () => Promise<unknown>): void => void fn().catch((err: unknown) => app.error(err))
      let handled = true
      if (ctrl && key === 'z' && !e.shiftKey && !typing) app.undo()
      else if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey)) && !typing) app.redo()
      else if (ctrl && key === 's') run(() => app.save(e.shiftKey))
      else if (ctrl && key === 'o') run(() => app.open())
      else if (typing || ctrl || e.altKey) handled = false
      else if (key === 'r') app.turn()
      else if (key === 'k') app.tilt()
      else if (key === 't') app.roll()
      else if (key === 'f') this.view.fit()
      else if (key === 'delete' || key === 'backspace') app.remove()
      else if (key === 'escape') app.select(null)
      else handled = false
      if (handled) e.preventDefault()
    })
  }

  render(): void {
    const app = this.app
    this.renderLibrary()
    this.renderSelection()
    byId('btn-undo', HTMLButtonElement).disabled = !app.history.canUndo
    byId('btn-redo', HTMLButtonElement).disabled = !app.history.canRedo
    byId('status', HTMLElement).textContent = app.statusText
    document.title = `${app.history.dirty ? '● ' : ''}${app.projectName} – StageForge`
    this.view.sync(app.doc, app.selected, app.freeEnds())
  }

  private renderLibrary(): void {
    const app = this.app
    if (this.shownSystem === app.system) return
    this.shownSystem = app.system
    byId('system', HTMLSelectElement).value = app.system
    const catalog = app.catalogs.trusses[app.system]
    const list = byId('parts', HTMLDivElement)
    list.replaceChildren()
    if (!catalog) return
    for (const p of straightParts(catalog)) {
      const length = `${formatNumber((p.length_mm ?? 0) / 1000)} m`
      const weight = p.weight_kg === null ? t('part.weightUnknown') : `${formatNumber(p.weight_kg, 1)} kg`
      const b = h('button', { className: 'part-btn' }, [
        h('span', { text: `${length} · ${p.id}` }),
        h('span', { className: 'w' }, [
          weight,
          ...(isUnverified(p) ? [h('span', { className: 'unverified', text: ' ⚠', title: t('part.unverified') })] : [])
        ])
      ])
      b.dataset.partId = p.id
      b.onclick = () => app.insert(p.id)
      list.append(b)
    }
  }

  private renderSelection(): void {
    const app = this.app
    const item = app.selection
    const r = item && resolveTruss(item, app.catalogs)
    byId('sel-empty', HTMLElement).hidden = !!item
    byId('sel-form', HTMLElement).hidden = !item
    byId('btn-roll', HTMLButtonElement).textContent = t('sel.roll', { step: app.rollStepOfSelection() })
    if (!item || !r) return
    const part = findPart(app.catalogs, item.catalogId)?.part
    const weight =
      part?.weight_kg == null ? t('part.weightUnknown') : `${formatNumber(part.weight_kg, 1)} kg`
    byId('sel-info', HTMLElement).replaceChildren(
      h('b', { text: displayName(item) }),
      ` · ${r.catalog.manufacturer} ${r.catalog.system} · ${formatNumber(r.length / 1000)} m · ${weight}`,
      h('br'),
      t('sel.orientation', { yaw: item.yaw, pitch: item.pitch, roll: item.roll }),
      ...(part && isUnverified(part) ? [h('br'), h('span', { className: 'unverified', text: `⚠ ${t('part.unverified')}` })] : [])
    )
    // do not overwrite a field while the user is typing in it
    const set = (input: HTMLInputElement, value: string): void => {
      if (document.activeElement !== input) input.value = value
    }
    set(this.fields.name, item.name)
    set(this.fields.position, item.position)
    set(this.fields.x, String(item.x))
    set(this.fields.y, String(item.y))
    set(this.fields.z, String(item.z))
  }
}
