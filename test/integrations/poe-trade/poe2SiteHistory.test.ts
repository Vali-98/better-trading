// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://pathofexile2.com/trade/search/poe2/Standard/first"}
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('wxt/browser', () => ({
    browser: { storage: { local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) } } },
}))
import { browser } from 'wxt/browser'
import { installSearchHistory } from '../../../src/integrations/poe-trade/searchHistory'
import { recordCurrentSearch } from '../../../src/lib/history'
import { bookmarkUrl } from '../../../src/integrations/poe-trade/navigation'
afterEach(() => {
    document.body.replaceChildren()
    vi.clearAllMocks()
})
it('records native Back/Forward steps on the new domain using /trade', () => {
    history.replaceState(null, '', '/trade/search/poe2/Standard/first')
    const controller = installSearchHistory()
    try {
        const length = history.length
        history.replaceState(null, '', '/trade/search/poe2/Standard/second')
        expect(history.length).toBe(length + 1)
        expect(location.pathname).toBe('/trade/search/poe2/Standard/second')
    } finally {
        controller.stop()
    }
})
it('stores submitted searches as PoE 2 instead of PoE 1', async () => {
    history.replaceState(null, '', '/trade/search/poe2/Standard/submitted')
    expect(await recordCurrentSearch()).toBe(true)
    expect(browser.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
            'trade-history': expect.objectContaining({
                value: [expect.objectContaining({ version: '2', slug: 'submitted' })],
            }),
        })
    )
})
it('uses the selected league for PoE 2 bookmarks on the new domain', () => {
    document.body.innerHTML =
        '<div id="trade"><div class="multiselect status-select"><span class="multiselect__single">PoE 2 PC</span></div><div class="multiselect status-select"><span class="multiselect__single">Conquerors of Wraeclast</span></div></div>'
    expect(bookmarkUrl({ location: { version: '2', type: 'search', slug: 'saved' } })).toBe(
        'https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast/saved'
    )
})
