import { readEncodedSearchQuery } from './encodedQuery'

const cache = new Map<string, boolean>()
function object(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value)
}
function empty(value: unknown): boolean {
    if (value === null || value === '') return true
    if (Array.isArray(value)) return value.every(empty)
    if (object(value)) return Object.values(value).every(empty)
    return false
}
export function isEmptySearchQuery(value: unknown): boolean {
    if (!object(value)) return false
    // Unknown fields are meaningful: never discard a search we cannot understand.
    return Object.entries(value).every(([key, value]) => {
        if (key === 'status')
            return (
                object(value) &&
                Object.keys(value).every((key) => key === 'option') &&
                ['any', 'online', 'onlineleague', 'securable'].includes(String(value.option))
            )
        if (key === 'stats')
            return (
                Array.isArray(value) &&
                value.every(
                    (group) =>
                        object(group) &&
                        Object.keys(group).every((key) => ['type', 'filters'].includes(key)) &&
                        ['and', 'or', 'not', 'count', 'if', 'weight'].includes(
                            String(group.type)
                        ) &&
                        Array.isArray(group.filters) &&
                        group.filters.length === 0
                )
            )
        if (key === 'filters') return empty(value)
        if (['name', 'type', 'term'].includes(key)) return empty(value)
        return false
    })
}

// Navigation hooks must stay synchronous. Bound input/output and cache only a
// small number of classifications; malformed/large/unknown searches stay usable.
export function isEmptySearchUrl(value: string | URL): boolean {
    try {
        const url = new URL(value, location.href)
        const path = url.pathname.replace(/\/live\/?$/, '').split('/')
        const slug = path.at(-1) ?? ''
        const query = url.searchParams.get('q')
        const key = query !== null ? `q:${query}` : slug
        if (key.length > 4096) return false
        if (cache.has(key)) return cache.get(key)!
        let data: unknown
        if (query !== null) data = JSON.parse(query)
        else {
            data = readEncodedSearchQuery(slug, 16384)
        }
        const result = isEmptySearchQuery(object(data) && 'query' in data ? data.query : data)
        if (cache.size >= 128) cache.delete(cache.keys().next().value!)
        cache.set(key, result)
        return result
    } catch {
        return false
    }
}
