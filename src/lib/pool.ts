import type { ConvertRequest, ConvertResponse, ConvertResult } from './types.ts'

export interface WorkerLike {
  postMessage(message: ConvertRequest): void
  terminate(): void
  onmessage: ((event: MessageEvent<ConvertResponse>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
}

interface Job {
  id: string
  request: ConvertRequest
  onStart?: () => void
  resolve: (result: ConvertResult) => void
  reject: (error: Error) => void
}

const abortError = () => new DOMException('Conversion cancelled', 'AbortError')

/**
 * Runs conversions on a few web workers. Encoding is synchronous inside
 * WebAssembly, so the only way to cancel a running job is to kill its worker.
 */
export class ConverterPool {
  #size: number
  #createWorker: () => WorkerLike
  #idle: WorkerLike[] = []
  #running = new Map<string, { worker: WorkerLike; job: Job }>()
  #queue: Job[] = []

  constructor(size: number, createWorker: () => WorkerLike) {
    this.#size = Math.max(1, size)
    this.#createWorker = createWorker
  }

  convert(id: string, request: ConvertRequest, onStart?: () => void): Promise<ConvertResult> {
    this.cancel(id)
    return new Promise((resolve, reject) => {
      this.#queue.push({ id, request, onStart, resolve, reject })
      this.#dispatch()
    })
  }

  cancel(id: string): void {
    const queued = this.#queue.findIndex((job) => job.id === id)
    if (queued !== -1) this.#queue.splice(queued, 1)[0].reject(abortError())

    const running = this.#running.get(id)
    if (running) {
      this.#running.delete(id)
      running.worker.terminate()
      running.job.reject(abortError())
      this.#dispatch()
    }
  }

  cancelAll(): void {
    for (const job of this.#queue.splice(0)) job.reject(abortError())
    for (const { worker, job } of this.#running.values()) {
      worker.terminate()
      job.reject(abortError())
    }
    this.#running.clear()
    for (const worker of this.#idle.splice(0)) worker.terminate()
  }

  #dispatch(): void {
    while (this.#queue.length > 0 && this.#running.size < this.#size) {
      const job = this.#queue.shift()!
      try {
        this.#start(job, this.#idle.pop() ?? this.#createWorker())
      } catch (error) {
        job.reject(error instanceof Error ? error : new Error(String(error)))
      }
    }
  }

  #start(job: Job, worker: WorkerLike): void {
    this.#running.set(job.id, { worker, job })

    const finish = (reusable: boolean) => {
      this.#running.delete(job.id)
      // A failed WebAssembly module can be left in a bad state, so replace it.
      if (reusable) this.#idle.push(worker)
      else worker.terminate()
    }

    worker.onmessage = ({ data }) => {
      finish(data.ok)
      if (data.ok) job.resolve(data.result)
      else job.reject(new Error(data.error))
      this.#dispatch()
    }
    worker.onerror = (event) => {
      finish(false)
      job.reject(new Error(event.message || 'The converter crashed. The image may be too large.'))
      this.#dispatch()
    }

    job.onStart?.()
    worker.postMessage(job.request)
  }
}
