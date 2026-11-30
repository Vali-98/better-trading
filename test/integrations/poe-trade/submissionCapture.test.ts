// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { installSubmissionCapture } from '../../../src/integrations/poe-trade/submissionCapture'
let stop: (() => void) | undefined
afterEach(() => {
    stop?.()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})
it('captures actual XHR submissions and their query without changing requests or responses', () => {
    const send = vi.spyOn(XMLHttpRequest.prototype, 'send').mockImplementation(() => {})
    const open = XMLHttpRequest.prototype.open
    const post = vi.spyOn(window, 'postMessage').mockImplementation(() => {})
    stop = installSubmissionCapture()
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/trade/search/Covens')
    const body = JSON.stringify({ query: { name: 'Mageblood' }, sort: { price: 'asc' } })
    xhr.send(body)
    Object.defineProperty(xhr, 'status', { value: 200 })
    Object.defineProperty(xhr, 'responseText', {
        value: JSON.stringify({ id: 'actual', result: ['private-listing'] }),
    })
    xhr.dispatchEvent(new Event('load'))
    expect(send).toHaveBeenCalledWith(body)
    const started = post.mock.calls[0][0]
    const completed = post.mock.calls[1][0]
    expect(started.type).toBe('bt-search-started')
    expect(completed).toEqual({
        type: 'bt-search-completed',
        id: started.id,
        url: location.origin + '/trade/search/Covens/actual',
        query: JSON.stringify({ name: 'Mageblood' }),
    })
    expect(JSON.stringify(completed)).not.toContain('private-listing')
    stop()
    expect(XMLHttpRequest.prototype.open).toBe(open)
    expect(XMLHttpRequest.prototype.send).toBe(send)
})
it('observes fetch clones and ignores unrelated or failed requests', async () => {
    const response = { ok: true, clone: vi.fn(() => ({ json: async () => ({ id: 'actual' }) })) }
    const fetch = vi.fn(async () => response)
    vi.stubGlobal('fetch', fetch)
    const post = vi.spyOn(window, 'postMessage').mockImplementation(() => {})
    stop = installSubmissionCapture()
    const body = JSON.stringify({ type: 'Amulet' })
    expect(await window.fetch('/api/trade2/search/poe2/Standard', { method: 'POST', body })).toBe(
        response
    )
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(post.mock.calls[1][0].url).toContain('/trade2/search/poe2/Standard/actual')
    await window.fetch('/api/trade/search/Standard')
    await window.fetch('https://example.com/api/trade/search/Standard', { method: 'POST', body })
    expect(response.clone).toHaveBeenCalledTimes(1)
    response.ok = false
    await window.fetch('/api/trade/search/Standard', { method: 'POST', body })
    expect(post.mock.calls.filter(([value]) => value.type === 'bt-search-completed')).toHaveLength(
        1
    )
    stop()
    expect(window.fetch).toBe(fetch)
})
