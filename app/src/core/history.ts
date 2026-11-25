// Undo/redo with whole snapshots. The document is immutable, so a snapshot is just a reference.
//
//   commit(next)  – a finished change (insert, delete, rotate, …), one undo step
//   preview(next) – a change in progress (dragging); does not create undo steps
//   commit()      – finishes the preview as one undo step

export class History<T> {
  private past: T[] = []
  private future: T[] = []
  private base: T
  private live: T
  private saved: T

  constructor(initial: T, private readonly limit = 200) {
    this.base = initial
    this.live = initial
    this.saved = initial
  }

  /** What the user sees right now (including a running preview). */
  get current(): T {
    return this.live
  }

  /** The last committed state (without preview). */
  get committed(): T {
    return this.base
  }

  get canUndo(): boolean {
    return this.past.length > 0
  }

  get canRedo(): boolean {
    return this.future.length > 0
  }

  /** True if the current state differs from the last saved one. */
  get dirty(): boolean {
    return this.live !== this.saved
  }

  preview(next: T): void {
    this.live = next
  }

  cancelPreview(): void {
    this.live = this.base
  }

  /** Commits `next`, or the running preview if called without argument. No-op if nothing changed. */
  commit(next: T = this.live): void {
    this.live = next
    if (next === this.base) return
    this.past.push(this.base)
    if (this.past.length > this.limit) this.past.shift()
    this.future = []
    this.base = next
  }

  undo(): boolean {
    const prev = this.past.pop()
    if (prev === undefined) return false
    this.future.push(this.base)
    this.base = prev
    this.live = prev
    return true
  }

  redo(): boolean {
    const next = this.future.pop()
    if (next === undefined) return false
    this.past.push(this.base)
    this.base = next
    this.live = next
    return true
  }

  /** New or opened project: forget all steps. */
  reset(state: T): void {
    this.past = []
    this.future = []
    this.base = state
    this.live = state
    this.saved = state
  }

  markSaved(): void {
    this.saved = this.base
  }
}
