import { currentLocation } from './location'
import { encodeSearchQuery } from './encodedQuery'
import { buildTradeUrl } from './urls'
import type { Trade } from '../../lib/bookmarks/storage'

// A ?q= payload overrides the pathname's search ID on the trade site. Persist a
// self-contained slug so updates, registration and v3 exports all retain it.
export async function snapshotBookmarkLocation(
    expected = location.href
): Promise<Trade['location']> {
    const url = new URL(expected)
    const context = currentLocation(url.pathname, url.origin)
    let slug = context.slug
    if (url.searchParams.has('q')) {
        let query: unknown
        try {
            const data: unknown = JSON.parse(url.searchParams.get('q')!)
            query = data && typeof data === 'object' && 'query' in data ? data.query : data
        } catch {
            throw new Error(
                'The current search URL has an invalid query. Run the search again before saving it.'
            )
        }
        if (!query || typeof query !== 'object' || Array.isArray(query))
            throw new Error(
                'The current search URL has an invalid query. Run the search again before saving it.'
            )
        slug = await encodeSearchQuery(query as Record<string, unknown>)
    }
    if (!slug) throw new Error('Run a trade search before saving it.')
    buildTradeUrl({ ...context, slug }, { origin: url.origin })
    if (location.href !== expected)
        throw new Error('The search changed while it was being captured. Please try again.')
    return { version: context.version, type: context.type, slug }
}
