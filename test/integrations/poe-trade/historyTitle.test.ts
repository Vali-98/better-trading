// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { gzipSync } from 'fflate'
vi.mock('../../../src/integrations/poe-trade/tradeStats', () => ({
    cachedTradeStatCatalog: vi.fn(async () => []),
}))
vi.mock('../../../src/lib/storage', () => ({ getValue: vi.fn(), setValue: vi.fn() }))
import { getValue, setValue } from '../../../src/lib/storage'
import { getHistory, recordCurrentSearch } from '../../../src/lib/history'
import { cachedTradeStatCatalog } from '../../../src/integrations/poe-trade/tradeStats'
import {
    historySearchSummary,
    historySearchTitle,
    formatStatValue,
} from '../../../src/integrations/poe-trade/historyTitle'
const encode = (query: unknown) =>
    btoa(
        Array.from(gzipSync(new TextEncoder().encode(JSON.stringify(query))), (byte) =>
            String.fromCharCode(byte)
        ).join('')
    )
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
const search = (query: unknown) => ({ slug: encode(query), type: 'search' })
afterEach(() => {
    document.body.replaceChildren()
    vi.resetAllMocks()
})
it('separates item titles from property names and bounds', () => {
    expect(
        historySearchSummary(
            search({
                name: 'Mageblood',
                filters: {
                    trade_filters: { filters: { price: { max: 100 } } },
                    misc_filters: { filters: { ilvl: { min: 85 } } },
                },
            })
        )
    ).toEqual({ title: 'Mageblood', filters: ['Price (≤100)', 'Item level (≥85)'] })
})
it.each([
    [
        { min: 2, max: 2 },
        'Leftmost 2 Magic Utility Flask constantly applies its Flask Effect to you',
    ],
    [{ min: 2 }, 'Leftmost ≥2 Magic Utility Flask constantly applies its Flask Effect to you'],
    [{ max: 0 }, 'Leftmost ≤0 Magic Utility Flask constantly applies its Flask Effect to you'],
    [
        { min: 1, max: 3 },
        'Leftmost 1–3 Magic Utility Flask constantly applies its Flask Effect to you',
    ],
])('fills single placeholders with exact values or explicit bounds (%j)', (value, expected) => {
    expect(
        formatStatValue(
            'Leftmost # Magic Utility Flask constantly applies its Flask Effect to you',
            value
        )
    ).toBe(expected)
})
it('does not confuse min/max bounds with independent damage endpoints', () => {
    expect(formatStatValue('Adds # to # Physical Damage', { min: 10, max: 20 })).toBe(
        'Adds # to # Physical Damage (10–20)'
    )
    expect(formatStatValue('Adds # to # Physical Damage', [10, 20])).toBe(
        'Adds 10 to 20 Physical Damage'
    )
    expect(formatStatValue('Adds # to # Physical Damage', {})).toBe('Adds # to # Physical Damage')
    expect(formatStatValue('+# to Life', { min: NaN })).toBe('+# to Life')
})
it('uses visible stat names as a fallback, ignoring disabled stats', () => {
    document.body.innerHTML =
        '<div class="search-advanced-pane"><div class="filter-group-body"><div class="filter"><span class="filter-title"><i class="mutate-type">explicit</i><span>+# to maximum Life</span></span></div><div class="filter disabled"><span class="filter-title"><i class="mutate-type">explicit</i><span>Disabled</span></span></div></div></div>'
    const query = {
        type: 'Amulet',
        stats: [
            {
                type: 'and',
                filters: [
                    { id: 'explicit.life', value: { min: 50 } },
                    { id: 'explicit.disabled', disabled: true },
                ],
            },
        ],
    }
    expect(historySearchSummary(search(query), true)).toEqual({
        title: 'Amulet',
        filters: ['≥50 to maximum Life'],
    })
    expect(historySearchSummary(search(query)).filters).toEqual(['Stat filters (≥50)'])
})
it('uses friendly fallbacks and bounded titles', () => {
    expect(historySearchTitle({ type: 'search', slug: 'H4sI_bad' })).toBe('Item search')
    expect(historySearchTitle({ type: 'exchange', slug: 'opaque' })).toBe('Currency exchange')
    expect(historySearchTitle(search({ name: 'a'.repeat(1000) })).length).toBe(200)
})
it('repairs old blob/combined titles without writing or changing saved URLs', async () => {
    const saved = search({
        type: 'Belt',
        filters: { armour_filters: { filters: { es: { min: 0 } } } },
    })
    const records = [
        { ...saved, title: '', id: 'old' },
        { ...saved, title: saved.slug, id: 'blob' },
        { ...saved, title: 'My saved title — Energy shield', id: 'combined' },
    ]
    vi.mocked(getValue).mockResolvedValue(records)
    const history = await getHistory()
    expect(history.map((entry) => entry.title)).toEqual(['Belt', 'Belt', 'My saved title'])
    expect(history[0].filters).toEqual(['Energy shield (≥0)'])
    expect(records[0].title).toBe('')
    expect(history[0].slug).toBe(saved.slug)
    expect(setValue).not.toHaveBeenCalled()
})
it('reuses cached metadata to save and display subtitles with values', async () => {
    vi.mocked(cachedTradeStatCatalog).mockResolvedValue([
        {
            id: 'explicit.flask',
            text: 'Leftmost # Magic Utility Flask constantly applies its Flask Effect to you',
            type: 'explicit',
        },
    ])
    const saved = search({
        name: 'Mageblood',
        stats: [{ type: 'and', filters: [{ id: 'explicit.flask', value: { min: 4, max: 4 } }] }],
    })
    history.replaceState(null, '', `/trade/search/Covens/${saved.slug}`)
    vi.mocked(getValue).mockResolvedValue([])
    expect(await recordCurrentSearch()).toBe(true)
    expect(setValue).toHaveBeenCalledWith('trade-history', [
        expect.objectContaining({
            title: 'Mageblood',
            filters: ['Leftmost 4 Magic Utility Flask constantly applies its Flask Effect to you'],
        }),
    ])
})
it('records a clicked bookmark destination rather than the draft URL currently on screen', async () => {
    history.replaceState(null, '', '/trade/search/Covens/draft')
    vi.mocked(getValue).mockResolvedValue([])
    await recordCurrentSearch('https://www.pathofexile.com/trade/search/Standard/saved')
    expect(setValue).toHaveBeenCalledWith('trade-history', [
        expect.objectContaining({ slug: 'saved', league: 'Standard' }),
    ])
})

it('keeps submitted query metadata so opaque result IDs can gain cached labels later', async () => {
    const query = {
        name: 'Mageblood',
        stats: [{ type: 'and', filters: [{ id: 'explicit.flask', value: { min: 4, max: 4 } }] }],
    }
    vi.mocked(getValue).mockResolvedValue([])
    await recordCurrentSearch(new URL('/trade/search/Covens/opaque', location.origin).href, query)
    const records = vi.mocked(setValue).mock.calls[0][1]
    vi.mocked(getValue).mockResolvedValue(records)
    vi.mocked(cachedTradeStatCatalog).mockResolvedValue([
        { id: 'explicit.flask', text: 'Leftmost # Flask', type: 'explicit' },
    ])
    expect((await getHistory())[0].filters).toEqual(['Leftmost 4 Flask'])
})

it.each([
    ['false', 'No'],
    ['true', 'Yes'],
    [false, 'No'],
    [true, 'Yes'],
])('shows explicit yes/no choice values (%j)', (option, expected) => {
    expect(
        historySearchSummary(
            search({ filters: { misc_filters: { filters: { corrupted: { option } } } } })
        ).filters
    ).toEqual([`Corrupted: ${expected}`])
})
it('refreshes legacy choice subtitles from stored query data without writing history', async () => {
    vi.mocked(getValue).mockResolvedValue([
        {
            type: 'search',
            slug: 'opaque',
            version: '1',
            title: 'Belt',
            filters: ['Corrupted'],
            query: { filters: { misc_filters: { filters: { corrupted: { option: 'false' } } } } },
        },
    ])
    expect((await getHistory())[0].filters).toEqual(['Corrupted: No'])
    expect(setValue).not.toHaveBeenCalled()
})
