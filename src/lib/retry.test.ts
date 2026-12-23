import { describe, expect, it, vi } from 'vitest'
import { withRetry } from './retry'

const outage = { data: null, error: { message: 'Failed to fetch' }, status: 0 }
const ok = { data: 'profil', error: null, status: 200 }

describe('withRetry', () => {
  it('po výpadku spojení dotaz zopakuje', async () => {
    const query = vi.fn().mockResolvedValueOnce(outage).mockResolvedValueOnce(ok)
    expect(await withRetry(query, [0, 0])).toBe(ok)
    expect(query).toHaveBeenCalledTimes(2)
  })

  it('po vyčerpání pokusů vrátí chybu', async () => {
    const query = vi.fn().mockResolvedValue(outage)
    expect(await withRetry(query, [0, 0])).toBe(outage)
    expect(query).toHaveBeenCalledTimes(3)
  })

  it('odmítnutí serverem neopakuje', async () => {
    const query = vi.fn().mockResolvedValue({ data: null, error: { message: 'no rows' }, status: 406 })
    await withRetry(query, [0, 0])
    expect(query).toHaveBeenCalledTimes(1)
  })
})
