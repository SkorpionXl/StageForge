// Modal dialogs on the single <dialog id="dialog"> element.

import { t } from '../../core/i18n'
import type { UnverifiedUse } from './app'
import { byId, h, paragraphs } from './dom'
import type { GlbConvention } from './gltf'

const CONVENTION_KEY = 'stageforge.glbConvention'

function dialogEl(): HTMLDialogElement {
  return byId('dialog', HTMLDialogElement)
}

export function isDialogOpen(): boolean {
  return dialogEl().open
}

function open<R>(cancelValue: R, build: (close: (r: R) => void) => Node[]): Promise<R> {
  const dlg = dialogEl()
  return new Promise((resolve) => {
    let done = false
    const close = (r: R): void => {
      if (done) return
      done = true
      dlg.close()
      resolve(r)
    }
    dlg.oncancel = (e) => {
      e.preventDefault() // Esc
      close(cancelValue)
    }
    dlg.replaceChildren(...build(close))
    dlg.showModal()
  })
}

function buttons(...list: HTMLButtonElement[]): HTMLDivElement {
  return h('div', { className: 'buttons' }, list)
}

export async function showMessage(title: string, text: string): Promise<void> {
  await open(false, (close) => {
    const ok = h('button', { className: 'primary', text: t('dialog.ok') })
    ok.onclick = () => close(true)
    return [h('h2', { text: title }), ...paragraphs(text), buttons(ok)]
  })
}

function savedConvention(): GlbConvention {
  try {
    return localStorage.getItem(CONVENTION_KEY) === 'A' ? 'A' : 'B'
  } catch {
    return 'B'
  }
}

/** Export dialog: safety notice, unverified parts, patch problems, axis convention. Null on cancel. */
export function showExportDialog(unverified: UnverifiedUse[], patchProblems: string[] = []): Promise<GlbConvention | null> {
  return open<GlbConvention | null>(null, (close) => {
    const total = unverified.reduce((s, u) => s + u.count, 0)
    const verification = total
      ? [
          h('p', { className: 'warn', text: `⚠ ${t('export.unverified', { count: total })}` }),
          h('ul', { className: 'unverified-list' }, unverified.map((u) => h('li', { text: `${u.id} × ${u.count}` })))
        ]
      : [h('p', { text: t('export.allVerified') })]
    const patch = patchProblems.length
      ? [
          h('p', { className: 'warn', text: `⚠ ${t('export.patchProblems')}` }),
          h('ul', { className: 'unverified-list' }, patchProblems.map((text) => h('li', { text })))
        ]
      : []

    const current = savedConvention()
    const radio = (value: GlbConvention, label: string): HTMLLabelElement => {
      const input = h('input')
      input.type = 'radio'
      input.name = 'convention'
      input.value = value
      input.checked = value === current
      return h('label', { className: 'radio' }, [input, label])
    }
    const conventions = h('fieldset', {}, [
      h('legend', { text: t('export.convention') }),
      radio('B', t('export.conventionB')),
      radio('A', t('export.conventionA'))
    ])

    const cancel = h('button', { text: t('dialog.cancel') })
    cancel.onclick = () => close(null)
    const ok = h('button', { className: 'primary', text: t('export.export') })
    ok.id = 'export-ok'
    ok.onclick = () => {
      const checked = conventions.querySelector<HTMLInputElement>('input:checked')
      const value: GlbConvention = checked?.value === 'A' ? 'A' : 'B'
      try {
        localStorage.setItem(CONVENTION_KEY, value)
      } catch {
        // storage blocked – the default is fine
      }
      close(value)
    }
    return [
      h('h2', { text: t('export.title') }),
      h('div', { className: 'notice-box' }, paragraphs(t('safety.long'))),
      ...verification,
      ...patch,
      conventions,
      buttons(cancel, ok)
    ]
  })
}
