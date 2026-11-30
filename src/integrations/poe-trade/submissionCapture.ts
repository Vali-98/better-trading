// Observe the site's own submissions; never issue requests or change their bodies.
export function installSubmissionCapture() {
    const originalOpen = XMLHttpRequest.prototype.open
    const originalSend = XMLHttpRequest.prototype.send
    const originalFetch = window.fetch
    const requests = new WeakMap<XMLHttpRequest, string>()
    let active = true
    const endpoint = (method: string, value: unknown) => {
        try {
            const url = new URL(String(value), location.href)
            return method.toUpperCase() === 'POST' &&
                url.origin === location.origin &&
                /^\/api\/trade2?\/(search|exchange)\/(?:[^/]+\/)?[^/]+\/?$/.test(url.pathname)
                ? url
                : undefined
        } catch {
            return undefined
        }
    }
    const begin = () => {
        const id = crypto.randomUUID()
        if (active) window.postMessage({ type: 'bt-search-started', id }, location.origin)
        return id
    }
    const complete = (id: string, endpoint: URL, body: unknown, response: unknown) => {
        try {
            if (
                !active ||
                typeof body !== 'string' ||
                body.length > 65536 ||
                !response ||
                typeof response !== 'object' ||
                !('id' in response) ||
                typeof response.id !== 'string' ||
                response.id.length > 65536 ||
                !/^[A-Za-z0-9_-]+$/.test(response.id)
            )
                return
            const parsed = JSON.parse(body)
            const query = parsed?.query ?? parsed
            if (!query || typeof query !== 'object' || Array.isArray(query)) return
            const url = new URL(endpoint.href)
            url.pathname = url.pathname.replace(/^\/api/, '').replace(/\/$/, '') + '/' + response.id
            url.search = ''
            window.postMessage(
                { type: 'bt-search-completed', id, url: url.href, query: JSON.stringify(query) },
                location.origin
            )
        } catch {
            /* Malformed metadata must not affect the site's response. */
        }
    }
    const open: typeof originalOpen = function (
        this: XMLHttpRequest,
        method: string,
        url: string | URL,
        ...args: unknown[]
    ) {
        requests.delete(this)
        const target = endpoint(method, url)
        if (target) requests.set(this, target.href)
        return Reflect.apply(originalOpen, this, [method, url, ...args])
    }
    const send: typeof originalSend = function (this: XMLHttpRequest, body) {
        const target = requests.get(this)
        if (target) {
            const id = begin()
            this.addEventListener(
                'load',
                () => {
                    try {
                        if (this.status >= 200 && this.status < 300)
                            complete(
                                id,
                                new URL(target),
                                body,
                                this.responseType === 'json'
                                    ? this.response
                                    : JSON.parse(this.responseText)
                            )
                    } catch {
                        /* Non-JSON responses remain untouched. */
                    }
                },
                { once: true }
            )
        }
        return originalSend.call(this, body)
    }
    const fetch: typeof originalFetch = async function (this: Window, ...args) {
        const input = args[0]
        const request =
            typeof Request !== 'undefined' && input instanceof Request ? input : undefined
        const target = endpoint(args[1]?.method ?? request?.method ?? 'GET', request?.url ?? input)
        let id: string | undefined
        let body: Promise<unknown> | undefined
        if (target) {
            id = begin()
            try {
                body = Promise.resolve(args[1]?.body ?? request?.clone().text()).catch(
                    () => undefined
                )
            } catch {
                /* Metadata is optional. */
            }
        }
        const response = await originalFetch.apply(this, args)
        if (target && id && response.ok && body) {
            try {
                void Promise.all([body, response.clone().json()])
                    .then(([body, data]) => complete(id!, target, body, data))
                    .catch(() => {})
            } catch {
                /* Do not change the response if cloning fails. */
            }
        }
        return response
    }
    XMLHttpRequest.prototype.open = open
    XMLHttpRequest.prototype.send = send
    window.fetch = fetch
    return () => {
        active = false
        if (XMLHttpRequest.prototype.open === open) XMLHttpRequest.prototype.open = originalOpen
        if (XMLHttpRequest.prototype.send === send) XMLHttpRequest.prototype.send = originalSend
        if (window.fetch === fetch) window.fetch = originalFetch
    }
}
