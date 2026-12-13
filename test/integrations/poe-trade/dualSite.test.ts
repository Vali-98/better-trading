import { afterEach, expect, it, vi } from 'vitest'
vi.mock('wxt/browser', () => ({
    browser: { storage: { local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) } } },
}))
import { currentLocation } from '../../../src/integrations/poe-trade/location'
import { buildTradeUrl, buildLiveSocketUrl } from '../../../src/integrations/poe-trade/urls'
import { bookmarkUrl, liveSearchUrl } from '../../../src/integrations/poe-trade/navigation'
import {
    parseLiveSearch,
    searchFromSocket,
} from '../../../src/integrations/poe-trade/live/protocol'
import { snapshotBookmarkLocation } from '../../../src/integrations/poe-trade/bookmarkSnapshot'
import { tradeStatCatalog } from '../../../src/integrations/poe-trade/tradeStats'
const slug =
    'H4sIAAAAAAAACqtWKi5JLCktVrKqVsovKMnMz1OyUkrMq1Sq1QHLFCtZRVcrlVQWpILFU5R0lNIyc0pSi0ASsbWxtQADy6BQQQAAAA'
const destination = {
    version: '2' as const,
    type: 'search',
    league: 'poe2/Conquerors of Wraeclast',
    slug,
}
afterEach(() => vi.unstubAllGlobals())
it.each([
    ['https://pathofexile2.com', 'trade'],
    ['https://www.pathofexile2.com', 'trade'],
    ['https://www.pathofexile.com', 'trade2'],
    ['https://pathofexile.com', 'trade2'],
])('parses and builds PoE 2 searches and sockets on %s', async (origin, path) => {
    const url = `${origin}/${path}/search/poe2/Conquerors%20of%20Wraeclast/${slug}`
    vi.stubGlobal('location', new URL(url))
    expect(currentLocation()).toEqual({
        ...destination,
        league: 'poe2/Conquerors%20of%20Wraeclast',
    })
    expect(buildTradeUrl(destination, { origin })).toBe(url)
    expect(liveSearchUrl(url)).toBe(url + '/live')
    expect(await snapshotBookmarkLocation()).toEqual({ version: '2', type: 'search', slug })
    const socket = `wss://${new URL(origin).host}/api/${path}/live/poe2/Conquerors%20of%20Wraeclast/${slug}`
    expect(buildLiveSocketUrl(destination, origin)).toBe(socket)
    expect(parseLiveSearch(url).socket).toBe(socket)
    expect(searchFromSocket(socket, 'Test').url).toBe(url)
})
it('keeps existing bookmarks on the current PoE 2 site without changing saved identities', () => {
    vi.stubGlobal(
        'location',
        new URL('https://pathofexile2.com/trade/search/poe2/Standard/current')
    )
    const bookmark = { location: { version: '2' as const, type: 'search', slug: 'saved' } }
    expect(bookmarkUrl(bookmark)).toBe('https://pathofexile2.com/trade/search/poe2/Standard/saved')
    expect(buildTradeUrl({ ...destination, version: '1', league: 'Standard' })).toContain(
        'https://www.pathofexile.com/trade/search/Standard/'
    )
})
it('uses each URL origin when parsing explicit destinations', () => {
    vi.stubGlobal('location', new URL('https://pathofexile2.com/trade/search/Standard/current'))
    expect(
        currentLocation('/trade/search/Standard/old', 'https://www.pathofexile.com').version
    ).toBe('1')
    expect(currentLocation('/trade/search/Standard/new', 'https://pathofexile2.com').version).toBe(
        '2'
    )
})
it('rejects unrelated origins, credentials and PoE 1 destinations on the PoE 2 host', () => {
    for (const origin of [
        'https://pathofexile2.com.evil.test',
        'https://user@pathofexile2.com',
        'http://pathofexile2.com',
        'https://pathofexile2.com:8443',
    ]) {
        expect(() => buildTradeUrl(destination, { origin })).toThrow()
        expect(() => parseLiveSearch(`${origin}/trade/search/poe2/Standard/abc`)).toThrow()
    }
    expect(() =>
        buildTradeUrl({ ...destination, version: '1' }, { origin: 'https://pathofexile2.com' })
    ).toThrow()
})
it('requests PoE 2 metadata from the new site using its native API path', async () => {
    vi.stubGlobal(
        'location',
        new URL('https://pathofexile2.com/trade/search/poe2/Standard/current')
    )
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ result: [] }) }))
    vi.stubGlobal('fetch', fetch)
    await tradeStatCatalog('2')
    expect(fetch).toHaveBeenCalledWith(
        'https://pathofexile2.com/api/trade/data/stats',
        expect.objectContaining({ credentials: 'include' })
    )
})
