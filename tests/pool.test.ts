import { describe, expect, it } from 'vitest'
import { ConverterPool, type WorkerLike } from '../src/lib/pool.ts'
import { DEFAULT_SETTINGS } from '../src/lib/settings.ts'
import type { ConvertRequest, ConvertResponse, ConvertResult } from '../src/lib/types.ts'

class FakeWorker implements WorkerLike {
  onmessage: WorkerLike['onmessage'] = null
  onerror: WorkerLike['onerror'] = null
  received: ConvertRequest[] = []
  terminated = false

  postMessage(message: ConvertRequest) {
    this.received.push(message)
  }
  terminate() {
    this.terminated = true
  }
  reply(data: ConvertResponse) {
    this.onmessage!({ data } as MessageEvent<ConvertResponse>)
  }
}

const request = { file: new Blob(), settings: DEFAULT_SETTINGS }
const success: ConvertResponse = { ok: true, result: {} as ConvertResult }

function setup(size: number) {
  const workers: FakeWorker[] = []
  const pool = new ConverterPool(size, () => {
    const worker = new FakeWorker()
    workers.push(worker)
    return worker
  })
  return { pool, workers }
}

describe('ConverterPool', () => {
  it('limits concurrency and reuses workers', async () => {
    const { pool, workers } = setup(2)
    const started: string[] = []
    const jobs = ['a', 'b', 'c'].map((id) => pool.convert(id, request, () => started.push(id)))
    expect(started).toEqual(['a', 'b'])

    workers[0].reply(success)
    await jobs[0]
    expect(started).toEqual(['a', 'b', 'c'])
    expect(workers).toHaveLength(2)
    expect(workers[0].received).toHaveLength(2)
  })

  it('cancels a queued job without starting it', async () => {
    const { pool, workers } = setup(1)
    void pool.convert('a', request)
    const queued = pool.convert('b', request)
    pool.cancel('b')
    await expect(queued).rejects.toMatchObject({ name: 'AbortError' })
    workers[0].reply(success)
    expect(workers[0].received).toHaveLength(1)
  })

  it('terminates the worker of a running job and moves on', async () => {
    const { pool, workers } = setup(1)
    const running = pool.convert('a', request)
    void pool.convert('b', request)
    pool.cancel('a')
    await expect(running).rejects.toMatchObject({ name: 'AbortError' })
    expect(workers[0].terminated).toBe(true)
    expect(workers[1].received).toHaveLength(1)
  })

  it('cancels the previous job when the same file is resubmitted', async () => {
    const { pool } = setup(1)
    const first = pool.convert('a', request)
    void pool.convert('a', request)
    await expect(first).rejects.toMatchObject({ name: 'AbortError' })
  })

  it.each([
    ['an error reply', (w: FakeWorker) => w.reply({ ok: false, error: 'bad image' })],
    ['a crash', (w: FakeWorker) => w.onerror!({ message: 'bad image' } as ErrorEvent)],
  ])('rejects and replaces the worker after %s', async (_, fail) => {
    const { pool, workers } = setup(1)
    const job = pool.convert('a', request)
    fail(workers[0])
    await expect(job).rejects.toThrow('bad image')
    expect(workers[0].terminated).toBe(true)

    void pool.convert('b', request)
    expect(workers).toHaveLength(2)
  })

  it('rejects everything on cancelAll', async () => {
    const { pool, workers } = setup(1)
    const jobs = ['a', 'b'].map((id) => pool.convert(id, request))
    pool.cancelAll()
    const results = await Promise.allSettled(jobs)
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected'])
    expect(workers.every((w) => w.terminated)).toBe(true)
  })
})
