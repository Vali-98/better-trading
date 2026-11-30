// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { gzipSync } from 'fflate'
import { isEmptySearchUrl } from '../../../src/integrations/poe-trade/emptySearch'
import { installSearchHistory } from '../../../src/integrations/poe-trade/searchHistory'
vi.mock('../../../src/integrations/poe-trade/tradeStats', () => ({
    cachedTradeStatCatalog: vi.fn(async () => []),
}))
vi.mock('../../../src/lib/storage', () => ({ getValue: vi.fn(), setValue: vi.fn() }))
import { getValue, setValue } from '../../../src/lib/storage'
import { recordCurrentSearch } from '../../../src/lib/history'
const reported =
    'H4sIAAAAAAAACqtWKi5JLCktVrKqVsovKMnMz1OyUipOTS4tSkzKSVWq1QHLFytZRVcrlVQWpCpZKSXmpSjpKKVl5pSkFoEkYmtjawH6Jta0RwAAAA'
const latestReported =
    'H4sIAAAAAAAAE6tWKi5JLCktVrKqVsovKMnMz1OyUipOTS4tSkzKSVWq1QHLA6Wjq5VKKgtSgbKJeSlKOkppmTklqUUgidja2FoA-ibWtEcAAAA'
const base = '/trade/search/Covens'
const encode = (data: unknown) =>
    btoa(
        Array.from(gzipSync(new TextEncoder().encode(JSON.stringify(data))), (byte) =>
            String.fromCharCode(byte)
        ).join('')
    )
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
afterEach(() => vi.restoreAllMocks())
it('recognizes the reported default and equivalent encodings without matching a hardcoded URL', () => {
    expect(isEmptySearchUrl(`${base}/${reported}`)).toBe(true)
    expect(isEmptySearchUrl(`${base}/${latestReported}`)).toBe(true)
    expect(isEmptySearchUrl(`/trade2/search/poe2/Standard/${reported}/live`)).toBe(true)
    expect(
        isEmptySearchUrl(
            `${base}/${encode({ stats: [{ type: 'and', filters: [] }], status: { option: 'online' } })}`
        )
    ).toBe(true)
    expect(
        isEmptySearchUrl(
            `${base}?q=${encodeURIComponent(JSON.stringify({ query: { status: { option: 'any' } }, sort: { price: 'asc' } }))}`
        )
    ).toBe(true)
})
it.each([
    { name: 'Mageblood' },
    { filters: { trade_filters: { filters: { price: { max: 10 } } } } },
    { stats: [{ type: 'and', filters: [{ id: 'explicit.life', value: { min: 0 } }] }] },
    { unknown: false },
    { unknown: {} },
])('keeps real or unfamiliar searches (%j)', (query) => {
    expect(isEmptySearchUrl(`${base}/${encode(query)}`)).toBe(false)
})
it('fails open for malformed, oversized and opaque search IDs', () => {
    for (const slug of [
        'opaque-id',
        'H4sI_invalid',
        encode({ name: 'a'.repeat(20000) }),
        'H4sI' + 'a'.repeat(5000),
    ]) {
        expect(isEmptySearchUrl(`${base}/${slug}`)).toBe(false)
    }
})
it.each([reported, latestReported])(
    'does not read or write saved history for default searches (%s)',
    async (slug) => {
        history.replaceState(null, '', `${base}/${slug}`)
        expect(await recordCurrentSearch()).toBe(false)
        expect(getValue).not.toHaveBeenCalled()
        expect(setValue).not.toHaveBeenCalled()
    }
)
it('does not create extra browser entries for automatic defaults but keeps real searches', () => {
    history.replaceState(null, '', base)
    const hook = installSearchHistory()
    try {
        const initial = history.length
        history.replaceState(null, '', `${base}/${reported}`)
        expect(history.length).toBe(initial)
        history.replaceState(null, '', `${base}/${encode({ name: 'Mageblood' })}`)
        expect(history.length).toBe(initial + 1)
        history.replaceState(null, '', `${base}/${reported}`)
        expect(history.length).toBe(initial + 1)
    } finally {
        hook.stop()
    }
})
it('still records opaque search IDs in saved history', async () => {
    vi.mocked(getValue).mockResolvedValue([])
    history.replaceState(null, '', `${base}/real-search`)
    expect(await recordCurrentSearch()).toBe(true)
    expect(setValue).toHaveBeenCalledWith('trade-history', [
        expect.objectContaining({ slug: 'real-search' }),
    ])
})
