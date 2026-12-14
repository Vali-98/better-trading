// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { tradeRoot, waitForTradeRoot } from '../../../src/integrations/poe-trade/root'
import { readBookmarkLeague } from '../../../src/integrations/poe-trade/bookmarkLeague'
afterEach(() => {
    document.body.replaceChildren()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})
it('accepts the actual new-site bootstrap before its route has rendered', async () => {
    vi.stubGlobal('location', new URL('https://pathofexile2.com/trade'))
    document.body.innerHTML = '<div id="app"></div>'
    expect(await waitForTradeRoot(new AbortController().signal)).toBe(
        document.querySelector('#app')
    )
})
it('waits for a legacy trade root rendered after DOMContentLoaded', async () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect')
    document.body.innerHTML = '<div id="app"></div>'
    const pending = waitForTradeRoot(new AbortController().signal)
    const root = document.createElement('div')
    root.id = 'trade'
    document.body.append(root)
    expect(await pending).toBe(root)
    expect(disconnect).toHaveBeenCalledOnce()
})
it('cancels observation when the extension is invalidated', async () => {
    const controller = new AbortController()
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect')
    const pending = waitForTradeRoot(controller.signal)
    controller.abort()
    expect(await pending).toBeNull()
    expect(disconnect).toHaveBeenCalledOnce()
    document.body.innerHTML = '<div id="trade"></div>'
    expect(await waitForTradeRoot(controller.signal)).toBeNull()
})
it.each([
    'https://pathofexile2.com/account',
    'https://www.pathofexile.com/trade',
    'https://example.com/trade',
])('does not treat an unrelated #app as the trade root (%s)', (url) => {
    vi.stubGlobal('location', new URL(url))
    document.body.innerHTML = '<div id="app"></div>'
    expect(tradeRoot()).toBeNull()
})
it('recognises league selectors added inside the new app root', () => {
    vi.stubGlobal('location', new URL('https://pathofexile2.com/trade/search/poe2/Standard'))
    document.body.innerHTML =
        '<div id="app"><div class="multiselect status-select"><span class="multiselect__single">PoE 2 PC</span></div><div class="multiselect status-select"><span class="multiselect__single">Hardcore</span></div></div>'
    expect(readBookmarkLeague()).toEqual({ league: 'poe2/Hardcore' })
})
