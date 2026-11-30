// Draws the library, inspector, toolbar and status from the app state and wires up input.

import { isUnverified, straightParts, trussSystems, type CatalogPart } from '../../core/catalog'
import { findMode } from '../../core/gdtf'
import { formatNumber, t, type MessageKey } from '../../core/i18n'
import { displayName, resolveTruss, type FixtureItem, type Item, type PlatformItem, type TrussItem } from '../../core/model'
import { patchRange, rangeText } from '../../core/patch'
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

type Tab = 'trusses' | 'platforms' | 'fixtures'
type Setter = (input: HTMLInputElement | HTMLSelectElement, value: string) => void

const metres = (mm: number): string => formatNumber(mm / 1000)
const kg = (w: number | null): string => (w === null ? t('part.weightUnknown') : `${formatNumber(w, 1)} kg`)

function partButton(p: CatalogPart, label: string, onClick: () => void): HTMLButtonElement {
  const b = h('button', { className: 'part-btn', title: [p.id, p.notes].filter(Boolean).join(' – ') }, [
    h('span', { text: label }),
    h('span', { className: 'w' }, [
      kg(p.weight_kg),
      ...(isUnverified(p) ? [h('span', { className: 'unverified', text: ' ⚠', title: t('part.unverified') })] : [])
    ])
  ])
  b.dataset.partId = p.id
  b.onclick = onClick
  return b
}

function options(select: HTMLSelectElement, list: [string, string][]): void {
  select.replaceChildren(
    ...list.map(([value, text]) => {
      const o = h('option', { text })
      o.value = value
      return o
    })
  )
}

export class Ui {
  private tab: Tab = 'trusses'
  private shownLibrary = ''
  private shownModes = ''
  private readonly fields = {
    name: byId('f-name', HTMLInputElement),
    position: byId('f-position', HTMLInputElement),
    x: byId('f-x', HTMLInputElement),
    y: byId('f-y', HTMLInputElement),
    z: byId('f-z', HTMLInputElement),
    height: byId('f-height', HTMLInputElement),
    preset: byId('f-preset', HTMLSelectElement),
    width: byId('f-width', HTMLInputElement),
    depth: byId('f-depth', HTMLInputElement),
    mode: byId('f-mode', HTMLSelectElement),
    fixtureId: byId('f-fixture-id', HTMLInputElement),
    mount: byId('f-mount', HTMLSelectElement),
    universe: byId('f-universe', HTMLInputElement),
    address: byId('f-address', HTMLInputElement),
    layer: byId('f-layer', HTMLInputElement)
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
    options(maker, app.platformMakers().map((k) => [k, k === 'Generic' ? t('platform.generic') : k]))
    maker.value = app.maker
    maker.onchange = () => app.setMaker(maker.value)

    options(this.fields.preset, [['', t('sel.presetNone')], ...app.heightPresets().map((mm): [string, string] => [String(mm), `${formatNumber(mm / 10)} cm`])])
    options(this.fields.mount, [
      ['hanging', t('fixture.hanging')],
      ['standing', t('fixture.standing')]
    ])
  }

  private bindButtons(): void {
    const app = this.app
    const run = (fn: () => Promise<unknown>): void => void fn().catch((e: unknown) => app.error(e))
    const click = (id: string, fn: () => void): void => {
      byId(id, HTMLButtonElement).onclick = fn
    }
    click('tab-trusses', () => this.setTab('trusses'))
    click('tab-platforms', () => this.setTab('platforms'))
    click('tab-fixtures', () => this.setTab('fixtures'))
    click('btn-load-gdtf', () => run(() => app.loadGdtf()))
    click('btn-next-free', () => app.nextFreeAddress())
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
    const convention = await showExportDialog(this.app.unverifiedUses(), this.app.patchTexts())
    return convention ? this.app.exportMvr(convention) : null
  }

  private bindFields(): void {
    const f = this.fields
    const app = this.app
    type NumberKey = 'x' | 'y' | 'z' | 'height' | 'width' | 'depth' | 'fixtureId' | 'universe' | 'address'
    const number = (input: HTMLInputElement, key: NumberKey, min?: number, max?: number): void => {
      input.onchange = () => {
        const text = input.value.trim()
        if (key === 'address' && text === '') return app.setField({ address: null })
        const v = Math.round(Number(text))
        const ok = text !== '' && Number.isFinite(v) && (min === undefined || v >= min) && (max === undefined || v <= max)
        if (ok) app.setField({ [key]: v })
        else this.render()
      }
    }
    number(f.x, 'x')
    number(f.y, 'y')
    number(f.z, 'z')
    number(f.height, 'height', 1)
    number(f.width, 'width', 1)
    number(f.depth, 'depth', 1)
    number(f.fixtureId, 'fixtureId', 1)
    number(f.universe, 'universe', 1)
    number(f.address, 'address', 1, 512)
    f.name.onchange = () => app.setField({ name: f.name.value.trim() })
    f.position.onchange = () => app.setField({ position: f.position.value.trim() })
    f.layer.onchange = () => app.setField({ layer: f.layer.value.trim() || 'Lighting' })
    f.preset.onchange = () => {
      if (f.preset.value) app.setField({ height: Number(f.preset.value) })
    }
    f.mode.onchange = () => app.setField({ mode: f.mode.value })
    f.mount.onchange = () => app.setField({ mount: f.mount.value === 'standing' ? 'standing' : 'hanging' })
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
    for (const tab of ['trusses', 'platforms', 'fixtures'] as const) {
      byId(`tab-${tab}`, HTMLButtonElement).classList.toggle('active', this.tab === tab)
      byId(`lib-${tab}`, HTMLElement).hidden = this.tab !== tab
    }
    byId('patch-problems', HTMLElement).replaceChildren(...app.patchTexts().map((text) => h('li', { text })))

    const types = app.fixtureTypeList()
    const shown = `${app.system}|${app.maker}|${types.map((ft) => ft.key).join('|')}`
    if (this.shownLibrary === shown) return
    this.shownLibrary = shown
    byId('system', HTMLSelectElement).value = app.system
    byId('platform-maker', HTMLSelectElement).value = app.maker

    const trusses = app.catalogs.trusses[app.system]
    byId('parts', HTMLDivElement).replaceChildren(
      ...(trusses
        ? straightParts(trusses).map((p) => partButton(p, `${metres(p.length_mm ?? 0)} m · ${p.id}`, () => app.insert(p.id)))
        : [])
    )

    const platforms = app.catalogs.platforms[app.maker]
    byId('platform-parts', HTMLDivElement).replaceChildren(
      ...(platforms?.parts ?? [])
        .filter((p) => p.kind === 'platform')
        .map((p) => {
          const size = isCustomSize(p) ? t('platform.custom') : `${metres(p.width_mm ?? 0)} × ${metres(p.depth_mm ?? 0)} m`
          const use = p.use ? ` · ${t(p.use === 'indoor' ? 'platform.indoor' : 'platform.outdoor')}` : ''
          return partButton(p, `${size}${use}`, () => app.insert(p.id))
        })
    )

    byId('fixture-empty', HTMLElement).hidden = types.length > 0
    byId('fixture-types', HTMLDivElement).replaceChildren(
      ...types.map((ft) => {
        const b = h('button', { className: 'part-btn', title: ft.key }, [
          h('span', { text: `${ft.manufacturer} ${ft.name}` }),
          h('span', { className: 'w', text: kg(ft.weightKg) })
        ])
        b.dataset.fixtureType = ft.key
        b.onclick = () => app.insertFixture(ft.key)
        return b
      })
    )
  }

  private renderSelection(): void {
    const app = this.app
    const item = app.selection
    byId('sel-empty', HTMLElement).hidden = !!item
    byId('sel-form', HTMLElement).hidden = !item
    if (!item) return
    const kind = item.type
    byId('field-position', HTMLElement).hidden = kind === 'platform'
    byId('field-z', HTMLElement).hidden = kind === 'platform'
    byId('label-z', HTMLElement).textContent = t(kind === 'fixture' ? 'sel.zHang' : 'sel.z')
    byId('field-height', HTMLElement).hidden = kind !== 'platform'
    byId('field-fixture', HTMLElement).hidden = kind !== 'fixture'
    byId('btn-tilt', HTMLButtonElement).hidden = kind !== 'truss'
    byId('btn-roll', HTMLButtonElement).hidden = kind !== 'truss'
    byId('btn-roll', HTMLButtonElement).textContent = t('sel.roll', { step: app.rollStepOfSelection() })
    byId('field-size', HTMLElement).hidden = true

    // do not overwrite a field while the user is typing in it
    const set: Setter = (input, value) => {
      if (document.activeElement !== input) input.value = value
    }
    set(this.fields.name, item.name)
    set(this.fields.x, String(item.x))
    set(this.fields.y, String(item.y))
    if (item.type === 'truss') this.renderTruss(item, set)
    else if (item.type === 'platform') this.renderPlatform(item, set)
    else this.renderFixture(item, set)
  }

  private info(item: Item, lines: (string | Node)[], unverified = false): void {
    byId('sel-info', HTMLElement).replaceChildren(
      h('b', { text: displayName(item) }),
      ...lines,
      ...(unverified ? [h('br'), h('span', { className: 'unverified', text: `⚠ ${t('part.unverified')}` })] : [])
    )
  }

  private renderTruss(item: TrussItem, set: Setter): void {
    const r = resolveTruss(item, this.app.catalogs)
    if (r) {
      this.info(
        item,
        [
          ` · ${r.catalog.manufacturer} ${r.catalog.system} · ${metres(r.length)} m · ${kg(r.part.weight_kg)}`,
          h('br'),
          t('sel.orientation', { yaw: item.yaw, pitch: item.pitch, roll: item.roll })
        ],
        isUnverified(r.part)
      )
    }
    set(this.fields.position, item.position)
    set(this.fields.z, String(item.z))
  }

  private renderPlatform(item: PlatformItem, set: Setter): void {
    const r = resolvePlatform(item, this.app.catalogs)
    byId('field-size', HTMLElement).hidden = !r?.custom
    if (r) {
      const maker = r.catalog.manufacturer === 'Generic' ? t('platform.generic') : r.catalog.manufacturer
      this.info(
        item,
        [
          ` · ${maker} ${metres(r.width)} × ${metres(r.depth)} m · ${kg(r.part.weight_kg)}`,
          h('br'),
          t('sel.turnOnly', { yaw: item.yaw }),
          ...(r.spec.legFromCatalogue ? [] : [h('br'), h('span', { className: 'hint', text: t('platform.schematicLegs') })])
        ],
        isUnverified(r.part)
      )
      set(this.fields.width, String(r.width))
      set(this.fields.depth, String(r.depth))
    }
    set(this.fields.height, String(item.height))
    set(this.fields.preset, this.app.heightPresets().includes(item.height) ? String(item.height) : '')
  }

  private renderFixture(item: FixtureItem, set: Setter): void {
    const app = this.app
    const type = app.fixtureTypes[item.fixtureType]
    const mode = findMode(type, item.mode)
    this.info(item, [
      ` · ${type ? `${type.manufacturer} ${type.name}` : item.fixtureType} · ${kg(type?.weightKg ?? null)}`,
      h('br'),
      t('sel.turnOnly', { yaw: item.yaw }),
      ...(mode?.schematic ? [h('br'), h('span', { className: 'hint', text: t('fixture.schematicBox') })] : [])
    ])
    const modes = `${item.uuid}|${type?.modes.map((m) => m.name).join('|') ?? ''}`
    if (this.shownModes !== modes) {
      this.shownModes = modes
      options(
        this.fields.mode,
        (type?.modes ?? []).map((m): [string, string] => [m.name, `${m.name} · ${t('fixture.channels', { count: m.footprint })}`])
      )
    }
    set(this.fields.mode, item.mode)
    set(this.fields.fixtureId, String(item.fixtureId))
    set(this.fields.mount, item.mount)
    set(this.fields.universe, String(item.universe))
    set(this.fields.address, item.address === null ? '' : String(item.address))
    set(this.fields.layer, item.layer)
    set(this.fields.position, item.position)
    set(this.fields.z, String(item.z))
    const range = patchRange(item, app.fixtureTypes)
    byId('patch-info', HTMLElement).textContent = range
      ? t('sel.patch', { range: rangeText(range), count: range.last - range.first + 1 })
      : t('sel.unpatched')
    byId('sel-problems', HTMLElement).replaceChildren(...app.patchTexts(item.uuid).map((text) => h('li', { text })))
  }
}
