// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
vi.mock('../../src/lib/history', () => ({ recordCurrentSearch: vi.fn(async () => true) }))
import { recordCurrentSearch } from '../../src/lib/history'
import {
    startSubmittedSearchRecording,
    recordSubmittedSearch,
    navigateAfterHistory,
} from '../../src/lib/submittedSearches'
afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
    vi.useRealTimers()
    document.body.replaceChildren()
})
function message(type: string, id: string, extra: Record<string, unknown> = {}) {
    window.dispatchEvent(
        new MessageEvent('message', {
            source: window,
            origin: location.origin,
            data: { type, id, ...extra },
        })
    )
}
const query = { name: 'Mageblood' }
const complete = (id: string) =>
    message('bt-search-completed', id, {
        url: 'https://www.pathofexile.com/trade/search/Covens/submitted',
        query: JSON.stringify(query),
    })
it('records completed button searches, never draft edits or duplicate responses', async () => {
    vi.useFakeTimers()
    document.body.innerHTML =
        '<div id="trade"><form><input><button class="search-btn" type="button"><span>Search</span></button></form></div>'
    const client = new QueryClient()
    const stop = startSubmittedSearchRecording(client)
    try {
        history.replaceState(null, '', '/trade/search/Covens/draft')
        document.querySelector('input')!.dispatchEvent(new Event('input', { bubbles: true }))
        message('bt-search-started', 'draft')
        complete('draft')
        expect(recordCurrentSearch).not.toHaveBeenCalled()
        document.querySelector<HTMLElement>('.search-btn span')!.click()
        document
            .querySelector('form')!
            .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
        message('bt-search-started', 'search')
        history.replaceState(null, '', '/trade/search/Covens/more-tinkering')
        complete('search')
        await Promise.resolve()
        expect(recordCurrentSearch).toHaveBeenCalledExactlyOnceWith(
            'https://www.pathofexile.com/trade/search/Covens/submitted',
            query
        )
        complete('search')
        message('bt-search-started', 'later-draft')
        complete('later-draft')
        expect(recordCurrentSearch).toHaveBeenCalledTimes(1)
    } finally {
        stop()
        client.clear()
    }
})
it('records Enter searches but not autocomplete selection or a shortcut-consumed Enter', async () => {
    vi.useFakeTimers()
    document.body.innerHTML =
        '<div id="trade"><div class="multiselect" tabindex="0"><input class="multiselect__input"></div></div>'
    const input = document.querySelector('input')!
    const client = new QueryClient()
    const stop = startSubmittedSearchRecording(client)
    try {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        await vi.advanceTimersByTimeAsync(2001)
        message('bt-search-started', 'not-submitted')
        complete('not-submitted')
        expect(recordCurrentSearch).not.toHaveBeenCalled()
        const consumed = new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            cancelable: true,
        })
        consumed.preventDefault()
        input.dispatchEvent(consumed)
        message('bt-search-started', 'shortcut')
        complete('shortcut')
        expect(recordCurrentSearch).not.toHaveBeenCalled()
        document
            .querySelector('.multiselect')!
            .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        message('bt-search-started', 'enter')
        await vi.advanceTimersByTimeAsync(3000)
        complete('enter')
        await Promise.resolve()
        expect(recordCurrentSearch).toHaveBeenCalledExactlyOnceWith(
            'https://www.pathofexile.com/trade/search/Covens/submitted',
            query
        )
    } finally {
        stop()
        client.clear()
    }
})
it('does not block navigation when saving history fails and cancels pending submits on cleanup', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(recordCurrentSearch).mockRejectedValueOnce(new Error('Storage failed'))
    const client = new QueryClient()
    await expect(
        recordSubmittedSearch(client, 'https://www.pathofexile.com/trade/search/Standard/saved')
    ).resolves.toBeUndefined()
    document.body.innerHTML = '<div id="trade"><button class="search-btn">Search</button></div>'
    const stop = startSubmittedSearchRecording(client)
    document.querySelector('button')!.click()
    stop()
    await vi.advanceTimersByTimeAsync(1)
    expect(recordCurrentSearch).toHaveBeenCalledTimes(1)
    client.clear()
})

it('allows bookmark navigation after successful, failed or stalled history writes', async () => {
    vi.useFakeTimers()
    const navigate = vi.fn()
    await navigateAfterHistory(Promise.resolve(), navigate)
    await navigateAfterHistory(Promise.reject(new Error('Failed')), navigate)
    expect(navigate).toHaveBeenCalledTimes(2)
    const stalled = navigateAfterHistory(new Promise(() => {}), navigate)
    await vi.advanceTimersByTimeAsync(150)
    await stalled
    expect(navigate).toHaveBeenCalledTimes(3)
    expect(vi.getTimerCount()).toBe(0)
})
