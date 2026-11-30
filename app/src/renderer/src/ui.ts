// Draws the library, inspector, toolbar and status from the app state and wires up input.

import { findPart, isUnverified, straightParts, trussSystems, type CatalogPart } from '../../core/catalog'
import { formatNumber, t, type MessageKey } from '../../core/i18n'
import { displayName, resolveTruss, type Item, type PlatformItem, type TrussItem } from '../../core/model'
import { isCustomSize, resolvePlatform } from '../../core/platform'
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

type Tab = 'trusses' | 'platforms'

const metres = (mm: number): string => formatNumber(mm / 1000)

function weightText(p: CatalogPart): string {
  return p.weight_kg === null ? t('part.weightUnknown') : `${formatNumber(p.weight_kg, 1)} kg`
}

function partButton(p: CatalogPart, label: string, onClick: () => void): HTMLButtonElement {
  const b = h('button', { className: 'part-btn', title: [p.id, p.notes].filter(Boolean).join(' – ') }, [
    h('span', { text: label }),
    h('span', { className: 'w' }, [
      weightText(p),
      ...(isUnverified(p) ? [h('span', { className: 'unverified', text: ' ⚠', title: t('part.unverified') })] : [])
    ])
  ])
  b.dataset.partId = p.id
  b.onclick = onClick
  return b
}

export class Ui {
  private tab: Tab = 'trusses'
  private shownLibrary = ''
  private readonly fields = {
    name: byId('f-name', HTMLInputElement),
    position: byId('f-position', HTMLInputElement),
    x: byId('f-x', HTMLInputElement),
    y: byId('f-y', HTMLInputElement),
    z: byId('f-z', HTMLInputElement),
    height: byId('f-height', HTMLInputElement),
    preset: byId('f-preset', HTMLSelectElement),
    width: byId('f-width', HTMLInputElement),
    depth: byId('f-depth', HTMLInputElement)
  }

  constructor(
    private readonly app: App,
    private readonly view: View
  ) {
    this.buildSelects()
    this.bindButtons()
    this.bindFields()
    this.bindKeys()
    app.onChange = () => this.render()
    this.render()
  }

  setTab(tab: Tab): void {
    this.tab = tab
    this.render()
  }

  private buildSelects(): void {
    const app = this.app
    const system = byId('system', HTMLSelectElement)
    for (const key of trussSystems(app.catalogs)) {
      const c = app.catalogs.trusses[key]
      const option = h('option', { text: `${c.manufacturer} ${key}`, title: c.description })
      option.value = key
      system.append(option)
    }
    system.value = app.system
    system.onchange = () => app.setSystem(system.value)

    const maker = byId('platform-maker', HTMLSelectElement)
    for (const key of app.platformMakers()) {
      const option = h('option', { text: key === 'Generic' ? t('platform.generic') : key })
      option.value = key
      maker.append(option)
    }
    maker.value = app.maker
    maker.onchange = () => app.setMaker(maker.value)

    const preset = this.fields.preset
    preset.append(h('option', { text: t('sel.presetNone') }))
    for (const mm of app.heightPresets()) {
      const option = h('option', { text: `${formatNumber(mm / 10)} cm` })
      option.value = String(mm)
      preset.append(option)
    }
  }

  private bindButtons(): void {
    const app = this.app
    const run = (fn: () => Promise<unknown>): void => void fn().catch((e: unknown) => app.error(e))
    const click = (id: string, fn: () => void): void => {
      byId(id, HTMLButtonElement).onclick = fn
    }
    click('tab-trusses', () => this.setTab('trusses'))
    click('tab-platforms', () => this.setTab('platforms'))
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
    const number = (input: HTMLInputElement, key: 'x' | 'y' | 'z' | 'height' | 'width' | 'depth'): void => {
      input.onchange = () => {
        const v = Number(input.value)
        const ok = input.value.trim() !== '' && Number.isFinite(v) && (key === 'x' || key === 'y' || key === 'z' || v > 0)
        if (ok) this.app.setField({ [key]: Math.round(v) })
        else this.render()
      }
    }
    number(f.x, 'x')
    number(f.y, 'y')
    number(f.z, 'z')
    number(f.height, 'height')
    number(f.width, 'width')
    number(f.depth, 'depth')
    f.name.onchange = () => this.app.setField({ name: f.name.value.trim() })
    f.position.onchange = () => this.app.setField({ position: f.position.value.trim() })
    f.preset.onchange = () => {
      if (f.preset.value) this.app.setField({ height: Number(f.preset.value) })
    }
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
    byId('tab-trusses', HTMLButtonElement).classList.toggle('active', this.tab === 'trusses')
    byId('tab-platforms', HTMLButtonElement).classList.toggle('active', this.tab === 'platforms')
    byId('lib-trusses', HTMLElement).hidden = this.tab !== 'trusses'
    byId('lib-platforms', HTMLElement).hidden = this.tab !== 'platforms'

    const shown = `${app.system}|${app.maker}`
    if (this.shownLibrary === shown) return
    this.shownLibrary = shown
    byId('system', HTMLSelectElement).value = app.system
    byId('platform-maker', HTMLSelectElement).value = app.maker

    const trusses = app.catalogs.trusses[app.system]
    byId('parts', HTMLDivElement).replaceChildren(
      ...(trusses
        ? straightParts(trusses).map((p) =>
            partButton(p, `${metres(p.length_mm ?? 0)} m · ${p.id}`, () => app.insert(p.id))
          )
        : [])
    )

    const platforms = app.catalogs.platforms[app.maker]
    byId('platform-parts', HTMLDivElement).replaceChildren(
      ...(platforms?.parts ?? [])
        .filter((p) => p.kind === 'platform')
        .map((p) => {
          const size = isCustomSize(p)
            ? t('platform.custom')
            : `${metres(p.width_mm ?? 0)} × ${metres(p.depth_mm ?? 0)} m`
          const use = p.use ? ` · ${t(p.use === 'indoor' ? 'platform.indoor' : 'platform.outdoor')}` : ''
          return partButton(p, `${size}${use}`, () => app.insert(p.id))
        })
    )
  }

  private renderSelection(): void {
    const app = this.app
    const item = app.selection
    byId('sel-empty', HTMLElement).hidden = !!item
    byId('sel-form', HTMLElement).hidden = !item
    if (!item) return
    const truss = item.type === 'truss'
    byId('field-position', HTMLElement).hidden = !truss
    byId('field-z', HTMLElement).hidden = !truss
    byId('field-height', HTMLElement).hidden = truss
    byId('btn-tilt', HTMLButtonElement).hidden = !truss
    byId('btn-roll', HTMLButtonElement).hidden = !truss
    byId('btn-roll', HTMLButtonElement).textContent = t('sel.roll', { step: app.rollStepOfSelection() })

    // do not overwrite a field while the user is typing in it
    const set = (input: HTMLInputElement | HTMLSelectElement, value: string): void => {
      if (document.activeElement !== input) input.value = value
    }
    set(this.fields.name, item.name)
    set(this.fields.x, String(item.x))
    set(this.fields.y, String(item.y))
    if (item.type === 'truss') this.renderTruss(item, set)
    else this.renderPlatform(item, set)
  }

  private info(item: Item, lines: (string | Node)[]): void {
    const part = findPart(this.app.catalogs, item.catalogId)?.part
    byId('sel-info', HTMLElement).replaceChildren(
      h('b', { text: displayName(item) }),
      ...lines,
      ...(part && isUnverified(part) ? [h('br'), h('span', { className: 'unverified', text: `⚠ ${t('part.unverified')}` })] : [])
    )
  }

  private renderTruss(item: TrussItem, set: (i: HTMLInputElement, v: string) => void): void {
    byId('field-size', HTMLElement).hidden = true
    const r = resolveTruss(item, this.app.catalogs)
    if (r) {
      this.info(item, [
        ` · ${r.catalog.manufacturer} ${r.catalog.system} · ${metres(r.length)} m · ${weightText(r.part)}`,
        h('br'),
        t('sel.orientation', { yaw: item.yaw, pitch: item.pitch, roll: item.roll })
      ])
    }
    set(this.fields.position, item.position)
    set(this.fields.z, String(item.z))
  }

  private renderPlatform(item: PlatformItem, set: (i: HTMLInputElement | HTMLSelectElement, v: string) => void): void {
    const r = resolvePlatform(item, this.app.catalogs)
    byId('field-size', HTMLElement).hidden = !r?.custom
    if (r) {
      const maker = r.catalog.manufacturer === 'Generic' ? t('platform.generic') : r.catalog.manufacturer
      this.info(item, [
        ` · ${maker} ${metres(r.width)} × ${metres(r.depth)} m · ${weightText(r.part)}`,
        h('br'),
        t('sel.turnOnly', { yaw: item.yaw }),
        ...(r.spec.legFromCatalogue ? [] : [h('br'), h('span', { className: 'hint', text: t('platform.schematicLegs') })])
      ])
      set(this.fields.width, String(r.width))
      set(this.fields.depth, String(r.depth))
    }
    set(this.fields.height, String(item.height))
    const preset = this.app.heightPresets().includes(item.height) ? String(item.height) : ''
    set(this.fields.preset, preset)
  }
}
