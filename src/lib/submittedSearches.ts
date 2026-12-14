import type { QueryClient } from '@tanstack/react-query'
import { recordCurrentSearch } from './history'
import { reportIntegrationIssue } from '../integrations/diagnostics'
import { tradeRoot } from '../integrations/poe-trade/root'

export function recordSubmittedSearch(
    client: QueryClient,
    url: string,
    query?: Record<string, unknown>
) {
    return (query ? recordCurrentSearch(url, query) : recordCurrentSearch(url))
        .then((saved) => {
            if (saved) void client.invalidateQueries({ queryKey: ['history'] })
        })
        .catch(() => reportIntegrationIssue('history', 'Recording submitted search failed'))
}

// Give same-tab bookmark clicks time to finish storage before unload, but never
// strand navigation on a failed or stalled extension storage operation.
export async function navigateAfterHistory(recording: Promise<unknown>, navigate: () => void) {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
        await Promise.race([
            recording,
            new Promise<void>((resolve) => {
                timer = setTimeout(resolve, 150)
            }),
        ])
    } catch {
        // Navigation remains usable even if saving history fails.
    } finally {
        clearTimeout(timer)
        navigate()
    }
}

// Only a confirmed request following an explicit Search/Enter action is saved.
// Autocomplete selection and URL-only draft edits never complete this handshake.
export function startSubmittedSearchRecording(client: QueryClient) {
    let armedUntil = 0
    const accepted = new Map<string, number>()
    const arm = () => {
        armedUntil = Date.now() + 2000
    }
    const click = (event: MouseEvent) => {
        if (event.button !== 0 || !(event.target instanceof Element)) return
        const button = tradeRoot()?.contains(event.target)
            ? event.target.closest('.search-btn')
            : null
        if (button && !button.matches(':disabled, [aria-disabled="true"]')) arm()
    }
    const submit = (event: SubmitEvent) => {
        if (
            event.target instanceof HTMLFormElement &&
            tradeRoot()?.contains(event.target) &&
            event.target.querySelector('.search-btn')
        )
            arm()
    }
    const enter = (event: KeyboardEvent) => {
        if (
            event.key !== 'Enter' ||
            event.defaultPrevented ||
            event.isComposing ||
            event.repeat ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            !(event.target instanceof Element) ||
            !event.target.matches('input,select,button,.multiselect') ||
            !tradeRoot()?.contains(event.target)
        )
            return
        arm()
    }
    const receive = (event: MessageEvent) => {
        if (
            event.source !== window ||
            event.origin !== location.origin ||
            typeof event.data?.id !== 'string' ||
            event.data.id.length > 100
        )
            return
        const data = event.data
        if (data.type === 'bt-search-started') {
            const now = Date.now()
            for (const [id, expires] of accepted) if (expires < now) accepted.delete(id)
            if (!armedUntil || now > armedUntil) return
            armedUntil = 0
            if (accepted.size >= 16) accepted.delete(accepted.keys().next().value!)
            accepted.set(data.id, now + 30000)
        } else if (data.type === 'bt-search-completed') {
            const expires = accepted.get(data.id)
            accepted.delete(data.id)
            if (
                !expires ||
                Date.now() > expires ||
                typeof data.url !== 'string' ||
                data.url.length > 65536 ||
                typeof data.query !== 'string' ||
                data.query.length > 65536
            )
                return
            try {
                const query: unknown = JSON.parse(data.query)
                if (query && typeof query === 'object' && !Array.isArray(query))
                    void recordSubmittedSearch(client, data.url, query as Record<string, unknown>)
            } catch {
                /* Ignore malformed bridge metadata. */
            }
        }
    }
    document.addEventListener('click', click, true)
    document.addEventListener('submit', submit, true)
    document.addEventListener('keydown', enter, true)
    window.addEventListener('message', receive)
    return () => {
        accepted.clear()
        document.removeEventListener('click', click, true)
        document.removeEventListener('submit', submit, true)
        document.removeEventListener('keydown', enter, true)
        window.removeEventListener('message', receive)
    }
}
