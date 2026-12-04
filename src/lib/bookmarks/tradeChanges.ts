import { browser } from 'wxt/browser'
import { getTrades, saveTrades, type Trade } from './storage'

export type TradeChange =
    | { type: 'create'; trade: Trade }
    | {
          type: 'patch'
          id: string
          changes: Partial<Pick<Trade, 'title' | 'location' | 'completedAt'>>
      }
    | { type: 'remove'; id: string }
    | { type: 'reorder'; ids: string[] }
    | { type: 'move-up'; id: string }

export function applyTradeChange(trades: Trade[], change: TradeChange): Trade[] {
    const validLocation = (value: Trade['location']) =>
        value &&
        ['1', '2'].includes(value.version) &&
        ['search', 'exchange'].includes(value.type) &&
        typeof value.slug === 'string' &&
        /^[A-Za-z0-9_-]+$/.test(value.slug)
    switch (change.type) {
        case 'create':
            if (
                !change.trade ||
                typeof change.trade.id !== 'string' ||
                !change.trade.id ||
                typeof change.trade.title !== 'string' ||
                !validLocation(change.trade.location) ||
                (change.trade.completedAt !== null && typeof change.trade.completedAt !== 'string')
            )
                throw new Error('Invalid trade.')
            if (trades.some((trade) => trade.id === change.trade.id))
                throw new Error('This trade already exists.')
            return [...trades, change.trade]
        case 'patch':
            if (
                !change.changes ||
                Object.keys(change.changes).some(
                    (key) => !['title', 'location', 'completedAt'].includes(key)
                ) ||
                ('title' in change.changes && typeof change.changes.title !== 'string') ||
                ('location' in change.changes && !validLocation(change.changes.location!)) ||
                ('completedAt' in change.changes &&
                    change.changes.completedAt !== null &&
                    typeof change.changes.completedAt !== 'string')
            )
                throw new Error('Invalid trade changes.')
            if (!trades.some((trade) => trade.id === change.id))
                throw new Error(
                    'This trade was deleted in another tab. Refresh the folder before editing it.'
                )
            return trades.map((trade) =>
                trade.id === change.id ? { ...trade, ...change.changes } : trade
            )
        case 'remove':
            return trades.filter((trade) => trade.id !== change.id)
        case 'reorder': {
            if (!Array.isArray(change.ids) || !change.ids.every((id) => typeof id === 'string'))
                throw new Error('Invalid trade order.')
            const byId = new Map(trades.map((trade) => [trade.id, trade]))
            const result: Trade[] = []
            for (const id of change.ids) {
                const trade = byId.get(id)
                if (trade) {
                    result.push(trade)
                    byId.delete(id)
                }
            }
            return [...result, ...byId.values()]
        }
        case 'move-up': {
            const result = [...trades]
            const index = result.findIndex((trade) => trade.id === change.id)
            if (index > 0) [result[index - 1], result[index]] = [result[index], result[index - 1]]
            return result
        }
        default:
            throw new Error('Invalid bookmark operation.')
    }
}

// This queue lives in the background, shared by all tabs. Each operation reads
// current storage after the preceding write, never a tab's cached folder array.
export function createTradeWriter() {
    const pending = new Map<string, Promise<Trade[]>>()
    return (folderId: string, change: TradeChange) => {
        const write = (pending.get(folderId) ?? Promise.resolve([]))
            .catch(() => [])
            .then(async () => {
                const next = applyTradeChange(await getTrades(folderId), change)
                await saveTrades(folderId, next)
                return next
            })
        pending.set(folderId, write)
        void write
            .finally(() => {
                if (pending.get(folderId) === write) pending.delete(folderId)
            })
            .catch(() => {})
        return write
    }
}

export async function changeTrades(folderId: string, change: TradeChange): Promise<Trade[]> {
    const response = await browser.runtime.sendMessage({
        query: 'bookmark-trade-change',
        folderId,
        change,
    })
    if (!response?.ok || !Array.isArray(response.trades))
        throw new Error(response?.error || 'Unable to update bookmarks.')
    return response.trades
}

export function registerTradeWriter() {
    const write = createTradeWriter()
    browser.runtime.onMessage.addListener((request: unknown, sender) => {
        const input = request as { query?: string; folderId?: string; change?: TradeChange }
        if (input?.query !== 'bookmark-trade-change') return
        if (
            sender.id !== browser.runtime.id ||
            typeof input.folderId !== 'string' ||
            !input.folderId ||
            !input.change
        )
            return Promise.resolve({ ok: false, error: 'Invalid bookmark request.' })
        return write(input.folderId, input.change).then(
            (trades) => ({ ok: true, trades }),
            (error) => ({
                ok: false,
                error: error instanceof Error ? error.message : 'Unable to update bookmarks.',
            })
        )
    })
}
