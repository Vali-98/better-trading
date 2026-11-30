import { currentLocation } from '../integrations/poe-trade/location'
import { historySearchSummary } from '../integrations/poe-trade/historyTitle'
import { getValue, setValue } from './storage'
import { isEmptySearchUrl, isEmptySearchQuery } from '../integrations/poe-trade/emptySearch'
import { cachedTradeStatCatalog } from '../integrations/poe-trade/tradeStats'

export interface HistoryEntry {
    id: string
    version: '1' | '2'
    type: string
    league: string
    slug: string
    title: string
    filters?: string[]
    query?: Record<string, unknown>
    createdAt: string
}

export async function getHistory() {
    const entries = (await getValue<HistoryEntry[]>('trade-history')) ?? []
    const catalogs = new Map(
        await Promise.all(
            [...new Set(entries.map((entry) => entry.version ?? '1'))].map(
                async (version) => [version, await cachedTradeStatCatalog(version)] as const
            )
        )
    )
    return entries.map((entry) => {
        const summary = historySearchSummary(
            entry,
            false,
            catalogs.get(entry.version ?? '1'),
            entry.query
        )
        const oldTitle = entry.title?.split(' — ')[0]
        return {
            ...entry,
            version: entry.version ?? '1',
            title:
                oldTitle && oldTitle !== entry.slug && !oldTitle.includes('Stat filters')
                    ? oldTitle
                    : summary.title,
            filters:
                summary.filters.length &&
                !summary.filters.some((filter) => filter.startsWith('Stat filters'))
                    ? summary.filters
                    : entry.filters?.length
                      ? entry.filters
                      : summary.filters,
        }
    })
}

let pendingWrite: Promise<unknown> = Promise.resolve()
export async function recordCurrentSearch(
    value = location.href,
    query?: Record<string, unknown>
): Promise<boolean> {
    const url = new URL(value, location.href)
    const context = currentLocation(url.pathname)
    const official =
        url.protocol === 'https:' &&
        !url.port &&
        !url.username &&
        !url.password &&
        ['www.pathofexile.com', 'pathofexile.com'].includes(url.hostname)
    if (
        (url.origin !== location.origin && !official) ||
        !context.slug ||
        !['search', 'exchange'].includes(context.type) ||
        !context.league
    )
        return Promise.resolve(false)
    if (context.type === 'search' && (query ? isEmptySearchQuery(query) : isEmptySearchUrl(url)))
        return Promise.resolve(false)
    const initial = historySearchSummary(context, url.href === location.href, [], query)
    const write = pendingWrite
        .catch(() => {})
        .then(async () => {
            const catalog = await cachedTradeStatCatalog(context.version)
            const summary = catalog.length
                ? historySearchSummary(context, false, catalog, query)
                : initial
            const history = await getHistory()
            const alreadyCurrent =
                history[0] &&
                ['version', 'type', 'league', 'slug'].every(
                    (key) =>
                        history[0][key as keyof HistoryEntry] ===
                        context[key as keyof typeof context]
                )
            if (alreadyCurrent) return false
            await setValue(
                'trade-history',
                [
                    {
                        ...context,
                        id: crypto.randomUUID(),
                        ...summary,
                        ...(query ? { query } : {}),
                        createdAt: new Date().toISOString(),
                    },
                    ...history,
                ].slice(0, 50)
            )
            return true
        })
    pendingWrite = write
    return write
}
