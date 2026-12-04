import { beforeEach, expect, it, vi } from 'vitest'
const stored = vi.hoisted(() => new Map<string, unknown>())
vi.mock('wxt/browser', () => ({
    browser: {
        storage: {
            local: {
                get: vi.fn(async (key: string) => ({ [key]: structuredClone(stored.get(key)) })),
                set: vi.fn(async (values: Record<string, unknown>) => {
                    for (const [key, value] of Object.entries(values))
                        stored.set(key, structuredClone(value))
                }),
            },
        },
    },
}))
import { browser } from 'wxt/browser'
import { createTradeWriter, applyTradeChange } from '../../../src/lib/bookmarks/tradeChanges'
import { saveTrades, getTrades, type Trade } from '../../../src/lib/bookmarks/storage'
const trade = (id: string): Trade => ({
    id,
    title: id,
    completedAt: null,
    location: { version: '1', type: 'search', slug: 'old' },
})
beforeEach(() => {
    stored.clear()
    vi.clearAllMocks()
})
it('keeps a new search location when a stale title editor saves afterward', async () => {
    await saveTrades('folder', [trade('a')])
    const stale = (await getTrades('folder'))[0]
    const write = createTradeWriter()
    await write('folder', {
        type: 'patch',
        id: 'a',
        changes: { location: { ...stale.location, slug: 'new' } },
    })
    await write('folder', { type: 'patch', id: stale.id, changes: { title: 'Renamed' } })
    expect((await getTrades('folder'))[0]).toMatchObject({
        title: 'Renamed',
        location: { slug: 'new' },
    })
})
it('serializes simultaneous operations from different tabs without losing fields or new trades', async () => {
    await saveTrades('folder', [trade('a'), trade('b')])
    const write = createTradeWriter()
    await Promise.all([
        write('folder', {
            type: 'patch',
            id: 'a',
            changes: { location: { ...trade('a').location, slug: 'new' } },
        }),
        write('folder', { type: 'patch', id: 'a', changes: { completedAt: 'today' } }),
        write('folder', { type: 'create', trade: trade('c') }),
        write('folder', { type: 'reorder', ids: ['b', 'a'] }),
    ])
    const result = await getTrades('folder')
    expect(result.map((t) => t.id)).toEqual(['b', 'a', 'c'])
    expect(result[1]).toMatchObject({ completedAt: 'today', location: { slug: 'new' } })
})
it('does not resurrect deleted trades through stale editors or reorders', async () => {
    await saveTrades('folder', [trade('a'), trade('b')])
    const write = createTradeWriter()
    await write('folder', { type: 'remove', id: 'a' })
    await expect(
        write('folder', { type: 'patch', id: 'a', changes: { title: 'Old editor' } })
    ).rejects.toThrow('deleted')
    await write('folder', { type: 'reorder', ids: ['a', 'b'] })
    expect((await getTrades('folder')).map((t) => t.id)).toEqual(['b'])
})
it('recovers after failed writes without pretending they succeeded', async () => {
    await saveTrades('folder', [trade('a')])
    vi.mocked(browser.storage.local.set).mockRejectedValueOnce(new Error('Quota'))
    const write = createTradeWriter()
    await expect(
        write('folder', { type: 'patch', id: 'a', changes: { title: 'Failed' } })
    ).rejects.toThrow('Quota')
    await write('folder', { type: 'patch', id: 'a', changes: { completedAt: 'today' } })
    expect((await getTrades('folder'))[0]).toMatchObject({ title: 'a', completedAt: 'today' })
})
it('rejects unexpected patch fields instead of replacing identifiers', () => {
    expect(() =>
        applyTradeChange([trade('a')], { type: 'patch', id: 'a', changes: { id: 'other' } } as any)
    ).toThrow('Invalid trade changes')
})
