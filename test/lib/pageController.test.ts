// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('../../src/lib/bookmarks/storage', () => ({ getFolders: vi.fn(), getTrades: vi.fn() }))
vi.mock('../../src/lib/history', () => ({ recordCurrentSearch: vi.fn() }))
import { getFolders, getTrades } from '../../src/lib/bookmarks/storage'
import { recordCurrentSearch } from '../../src/lib/history'
import { startPageController } from '../../src/lib/pageController'
afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
})

it.each([
    [
        '<div class="search-bar"><div class="search-left"><span class="multiselect__single">Greentusk Sanctuary Sword</span><input value=""></div></div>',
        'Greentusk Sanctuary Sword',
    ],
    [
        '<div class="search-advanced-items"><div class="filter-group"><div class="filter-property"><span class="multiselect__single">Sword</span></div><div class="filter-property"><span class="multiselect__single">Unique</span></div></div></div>',
        'Sword (Unique)',
    ],
])('renames unsaved PoE 2 search tabs from the controls (%s)', async (markup, title) => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    window.history.replaceState({}, '', '/trade2/search/poe2/Standard/unsaved')
    document.body.innerHTML = `<div id="app">${markup}</div>`
    document.title = 'Trade'
    vi.mocked(getFolders).mockResolvedValue([])
    const client = new QueryClient()
    const stop = startPageController(client)
    try {
        await vi.waitFor(() => expect(document.title).toBe(`${title} - Trade`))
    } finally {
        stop()
        client.clear()
    }
})

it('keeps healthy bookmark titles and does not record draft URL changes', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    window.history.replaceState({}, '', '/trade/search/Standard/abc')
    document.title = 'Trade'
    vi.mocked(recordCurrentSearch).mockRejectedValue(new Error('Storage unavailable'))
    vi.mocked(getFolders).mockResolvedValue([
        { id: 'bad', title: 'Bad', version: '1', icon: null, archivedAt: null },
        { id: 'good', title: 'Good', version: '1', icon: null, archivedAt: null },
    ])
    vi.mocked(getTrades).mockImplementation(async (id) => {
        if (id === 'bad') throw new Error('Malformed folder')
        return [
            {
                id: 'trade',
                title: 'Healthy search',
                completedAt: null,
                location: { version: '1', type: 'search', slug: 'abc' },
            },
        ]
    })
    const client = new QueryClient()
    const stop = startPageController(client)
    try {
        await vi.waitFor(() => expect(document.title).toBe('Healthy search - Trade'))
        expect(recordCurrentSearch).not.toHaveBeenCalled()
    } finally {
        stop()
        client.clear()
    }
})
