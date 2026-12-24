import { settings } from './preferences'
import { write, type Library, type Archive } from './storage'

export type SaveStatus = 'Kaydediliyor' | 'Kaydedildi' | 'Kayıt başarısız'

// Only a committed snapshot is a valid baseline for calculating the next diff.
export class Drafts {
  private saved?: Library
  private pending?: Library
  private running?: Promise<boolean>
  private timer?: number
  private since?: number

  constructor(
    initial: Library | undefined,
    private status: (value: SaveStatus) => void,
    private removed: (id: string) => void,
  ) {
    this.saved = initial
  }

  get dirty() {
    return !!this.pending || !!this.running
  }

  schedule(next: Library) {
    if (next === this.saved && !this.dirty) return
    const delay = settings().delay
    const immediate = !delay || next.id !== this.saved?.id || next.docs.length !== this.saved?.docs.length
    this.pending = next
    this.status('Kaydediliyor')
    if (immediate) {
      void this.flush()
      return
    }
    const now = performance.now()
    this.since ??= now
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => void this.flush(), Math.min(delay, 2000 - (now - this.since)))
  }

  private async drain() {
    while (this.pending) {
      const next = this.pending
      this.pending = undefined
      this.since = undefined
      window.clearTimeout(this.timer)
      try {
        const removed = await write(this.saved, next)
        this.saved = next
        removed.forEach(this.removed)
      } catch {
        this.pending ??= next
        this.status('Kayıt başarısız')
        return false
      }
    }
    this.status('Kaydedildi')
    return true
  }

  flush(): Promise<boolean> {
    if (this.running) return this.running
    if (!this.pending) return Promise.resolve(true)
    this.status('Kaydediliyor')
    this.running = this.drain().finally(() => {
      this.running = undefined
    })
    return this.running
  }

  // Import is an explicit transaction. A failed import must not appear on a later retry.
  async importLibrary(next: Library, archive?: Archive) {
    if (this.dirty) throw Error('Taslak kaydı sürüyor.')
    this.status('Kaydediliyor')
    this.running = write(this.saved, next, archive)
      .then(
        () => {
          this.saved = next
          return true
        },
        () => false,
      )
      .finally(() => {
        this.running = undefined
        this.status('Kaydedildi')
      })
    if (!(await this.running)) throw Error('Taslaklar kaydedilemedi.')
  }
}
