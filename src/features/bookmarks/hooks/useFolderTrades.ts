import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getTrades } from '../../../lib/bookmarks/storage'
import { changeTrades, type TradeChange } from '../../../lib/bookmarks/tradeChanges'
import { bookmarkQueryKeys } from '../../../lib/bookmarks/queryKeys'

export function useFolderTrades(folderId: string) {
    const client = useQueryClient()
    const queryKey = bookmarkQueryKeys.trades(folderId)
    const trades = useQuery({ queryKey, queryFn: () => getTrades(folderId) })
    const mutation = useMutation({
        mutationFn: (change: TradeChange) => changeTrades(folderId, change),
        onMutate: async () => {
            await client.cancelQueries({ queryKey })
        },
        onError: () => client.invalidateQueries({ queryKey }),
        onSuccess: () => client.invalidateQueries({ queryKey }),
    })
    const reorderMutation = useMutation({
        mutationFn: (change: TradeChange) => changeTrades(folderId, change),
        meta: { silentSuccess: true },
        onSettled: () => client.invalidateQueries({ queryKey }),
    })
    return { trades, mutation, reorderMutation, queryKey, client }
}
