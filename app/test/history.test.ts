import { describe, expect, it } from 'vitest'
import { History } from '../src/core/history'

describe('History', () => {
  it('commit, undo, redo', () => {
    const h = new History('a')
    h.commit('b')
    h.commit('c')
    expect(h.undo()).toBe(true)
    expect(h.current).toBe('b')
    expect(h.redo()).toBe(true)
    expect(h.current).toBe('c')
    expect(h.redo()).toBe(false)
  })

  it('a new change clears redo', () => {
    const h = new History('a')
    h.commit('b')
    h.undo()
    h.commit('x')
    expect(h.canRedo).toBe(false)
    h.undo()
    expect(h.current).toBe('a')
  })

  it('committing the same state is not an undo step', () => {
    const h = new History('a')
    h.commit('a')
    expect(h.canUndo).toBe(false)
  })

  it('a drag (many previews) is one undo step', () => {
    const h = new History('start')
    h.preview('p1')
    h.preview('p2')
    expect(h.committed).toBe('start')
    h.commit()
    expect(h.current).toBe('p2')
    h.undo()
    expect(h.current).toBe('start')
    expect(h.canUndo).toBe(false)
  })

  it('cancelPreview goes back to the committed state', () => {
    const h = new History('a')
    h.preview('b')
    h.cancelPreview()
    expect(h.current).toBe('a')
  })

  it('dirty until saved, reset forgets everything', () => {
    const h = new History('a')
    expect(h.dirty).toBe(false)
    h.commit('b')
    expect(h.dirty).toBe(true)
    h.markSaved()
    expect(h.dirty).toBe(false)
    h.undo()
    expect(h.dirty).toBe(true)
    h.reset('z')
    expect(h.dirty || h.canUndo || h.canRedo).toBe(false)
  })

  it('keeps at most `limit` steps', () => {
    const h = new History(0, 3)
    for (let i = 1; i <= 10; i++) h.commit(i)
    let steps = 0
    while (h.undo()) steps++
    expect(steps).toBe(3)
    expect(h.current).toBe(7)
  })
})
