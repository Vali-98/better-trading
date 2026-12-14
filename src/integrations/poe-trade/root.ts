import { isPoe2Origin } from './site'

export function tradeRoot(): Element | null {
    return (
        document.querySelector('#trade') ??
        (isPoe2Origin(location.origin) && /^\/trade(?:\/|$)/.test(location.pathname)
            ? document.querySelector('#app')
            : null)
    )
}

// The new site serves an empty #app and mounts its route asynchronously. The
// sidebar does not need the filter UI to exist yet; controllers observe it later.
export function waitForTradeRoot(signal: AbortSignal): Promise<Element | null> {
    if (signal.aborted) return Promise.resolve(null)
    const root = tradeRoot()
    if (root) return Promise.resolve(root)
    return new Promise((resolve) => {
        const finish = (root: Element | null) => {
            observer.disconnect()
            signal.removeEventListener('abort', abort)
            resolve(root)
        }
        const abort = () => finish(null)
        const observer = new MutationObserver(() => {
            const root = tradeRoot()
            if (root) finish(root)
        })
        signal.addEventListener('abort', abort, { once: true })
        observer.observe(document.documentElement ?? document, { childList: true, subtree: true })
    })
}
