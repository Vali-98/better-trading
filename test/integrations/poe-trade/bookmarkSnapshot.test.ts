import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const stored = vi.hoisted(() => new Map<string, unknown>())
vi.mock('wxt/browser', () => ({
    browser: {
        storage: {
            local: {
                get: async (key: string) => ({ [key]: stored.get(key) }),
                set: async (values: Record<string, unknown>) => {
                    for (const [key, value] of Object.entries(values)) stored.set(key, value)
                },
            },
        },
    },
}))
import { snapshotBookmarkLocation } from '../../../src/integrations/poe-trade/bookmarkSnapshot'
import { readEncodedSearchQuery } from '../../../src/integrations/poe-trade/encodedQuery'
import { getTrades, saveTrades, type Folder, type Trade } from '../../../src/lib/bookmarks/storage'
import { serialize, deserialize } from '../../../src/lib/bookmarks/export'
const oldSlug =
    'H4sIAAAAAAAACm2Q3WrDMAyF3-VcmxBnTeP4VUYJbqwNDy8Ottw1BL_7SANb9qMbSRw-SUcrEhvOCXpFmNmFCRqJxhzN1ROKeOgJ-nkFLzNBw0wWAi_OM8VdcBYadJ-9Gx1XGzA0vVRdrVTTQcC6tE2z0BwzFfEvIeu2lnV7ejpB4GZ8pu2mdzdBN6p8QXOibEO1p4EDGz9YujNFx8sfUjbf5K91qpPduW37HuVSLgdDu9Hh0B_K0TC9hrj8-NcbfZCvzHVJCWWLT3kYq6JWAQAA'
const folder: Folder = {
    id: 'folder',
    title: 'arc hiero',
    version: '1',
    icon: null,
    archivedAt: null,
}
function page(value: string) {
    vi.stubGlobal('location', new URL(value, 'https://www.pathofexile.com'))
}
function editedQuery() {
    const query = structuredClone(readEncodedSearchQuery(oldSlug)!)
    const stats = query.stats as { filters: { value?: { min: number } }[] }[]
    stats[0].filters[1].value!.min = 29
    return query
}
beforeEach(() => stored.clear())
afterEach(() => vi.unstubAllGlobals())
it('preserves the valid query from the reported backup when no overriding query exists', async () => {
    page(`/trade/search/Covens/${oldSlug}`)
    expect(await snapshotBookmarkLocation()).toEqual({
        version: '1',
        type: 'search',
        slug: oldSlug,
    })
})
it.each([false, true])(
    'persists overriding q filters instead of the old search ID, including v3 exports (wrapped: %s)',
    async (wrapped) => {
        const query = editedQuery()
        const q = wrapped ? { query, sort: { price: 'asc' } } : query
        page(`/trade/search/Covens/${oldSlug}?q=${encodeURIComponent(JSON.stringify(q))}`)
        const location = await snapshotBookmarkLocation()
        expect(location.slug).not.toBe(oldSlug)
        expect(readEncodedSearchQuery(location.slug)).toEqual(query)
        const trade: Trade = { id: 'existing', title: 'Abyss Jewel', completedAt: null, location }
        await saveTrades(folder.id, [trade])
        expect(readEncodedSearchQuery((await getTrades(folder.id))[0].location.slug)).toEqual(query)
        const exported = serialize(folder, await getTrades(folder.id))
        expect(exported.startsWith('3:')).toBe(true)
        expect(readEncodedSearchQuery(deserialize(exported).trades[0].location.slug)).toEqual(query)
        // Recreating a trade with the same title does not restore the previous query.
        await saveTrades(folder.id, [{ ...trade, id: 'replacement' }])
        expect(readEncodedSearchQuery((await getTrades(folder.id))[0].location.slug)).toEqual(query)
    }
)
it('captures q-only URLs before the site has assigned a search ID', async () => {
    page('/trade2/search/poe2/Standard?q=' + encodeURIComponent(JSON.stringify({ type: 'Amulet' })))
    const location = await snapshotBookmarkLocation()
    expect(location.version).toBe('2')
    expect(readEncodedSearchQuery(location.slug)).toEqual({ type: 'Amulet' })
})
it.each(['invalid', 'null', '[]', '{"query":null}', ''])(
    'rejects invalid q data rather than silently saving the stale path (%j)',
    async (q) => {
        page(`/trade/search/Covens/${oldSlug}?q=${encodeURIComponent(q)}`)
        await expect(snapshotBookmarkLocation()).rejects.toThrow('invalid query')
        expect(stored.size).toBe(0)
    }
)
it('does not save a snapshot after navigation changes during encoding', async () => {
    page(`/trade/search/Covens/${oldSlug}?q=${encodeURIComponent(JSON.stringify(editedQuery()))}`)
    const snapshot = snapshotBookmarkLocation()
    page('/trade/search/Covens/different')
    await expect(snapshot).rejects.toThrow('search changed')
    expect(stored.size).toBe(0)
})
it('rejects non-trade destinations', async () => {
    page('/trade')
    await expect(snapshotBookmarkLocation()).rejects.toThrow()
    page('https://example.com/trade/search/Standard/abc')
    await expect(snapshotBookmarkLocation()).rejects.toThrow('Invalid trade origin')
})
