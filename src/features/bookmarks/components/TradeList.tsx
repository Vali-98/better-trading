import { ActionsMenu } from '../../../components/ActionsMenu'
import { bookmarkUrl } from '../../../integrations/poe-trade/navigation'
import { BookmarkLiveAction } from '../../liveSearch/BookmarkLiveAction'
import { DragHandle, SortableItem, SortableList } from '../../../components/Sortable'
import { Icon } from '../../../components/Icon'
import { type Trade } from '../../../lib/bookmarks/storage'
import type { MouseEvent } from 'react'
import { navigateAfterHistory } from '../../../lib/submittedSearches'

export function TradeList({
    trades,
    onMove,
    onComplete,
    onEdit,
    onCopy,
    onLocation,
    onMoveUp,
    onDelete,
    onVisit,
}: {
    trades: Trade[]
    onMove: (from: number, to: number) => void
    onComplete: (trade: Trade) => void
    onEdit: (trade: Trade) => void
    onCopy: (trade: Trade) => void
    onLocation: (trade: Trade) => void
    onMoveUp: (trade: Trade) => void
    onDelete: (trade: Trade) => void
    onVisit: (url: string) => Promise<void>
}) {
    const visit = (event: MouseEvent<HTMLAnchorElement>) => {
        if (
            event.defaultPrevented ||
            !event.currentTarget.hasAttribute('href') ||
            ![0, 1].includes(event.button)
        )
            return
        const url = event.currentTarget.href
        const recording = onVisit(url)
        if (
            event.button === 0 &&
            !event.metaKey &&
            !event.ctrlKey &&
            !event.shiftKey &&
            !event.altKey
        ) {
            event.preventDefault()
            void navigateAfterHistory(recording, () => location.assign(url))
        }
    }
    return (
        <SortableList ids={trades.map((trade) => trade.id)} onMove={onMove}>
            {trades.map((trade) => (
                <SortableItem key={trade.id} id={trade.id} className="bt-trade-row">
                    <a
                        className="flex-1 underline"
                        onClick={visit}
                        onAuxClick={visit}
                        href={bookmarkUrl(trade)}
                        aria-disabled={!bookmarkUrl(trade)}>
                        {trade.completedAt && (
                            <span className="bt-completed" aria-label="Completed">
                                ✓{' '}
                            </span>
                        )}
                        {trade.title}
                        {!bookmarkUrl(trade) && (
                            <small className="bt-invalid-link"> — Link unavailable</small>
                        )}
                    </a>
                    <ActionsMenu label={'Actions for ' + trade.title}>
                        <button onClick={() => onComplete(trade)}>
                            {trade.completedAt ? 'Uncomplete trade' : 'Complete trade'}
                        </button>
                        <button onClick={() => onEdit(trade)}>Edit trade</button>
                        <button disabled={!bookmarkUrl(trade)} onClick={() => onCopy(trade)}>
                            Copy trade URL
                        </button>
                        {trade.location.type === 'search' && (
                            <>
                                <a
                                    onClick={visit}
                                    onAuxClick={visit}
                                    aria-disabled={!bookmarkUrl(trade, { live: true })}
                                    href={bookmarkUrl(trade, { live: true })}>
                                    Open live search
                                </a>
                                <BookmarkLiveAction trades={[trade]} />
                            </>
                        )}
                        <button onClick={() => onLocation(trade)}>Update trade location</button>
                        <button onClick={() => onMoveUp(trade)}>Move up</button>
                        <button onClick={() => onDelete(trade)}>Delete trade</button>
                    </ActionsMenu>
                    <DragHandle label={'Drag ' + trade.title + ' to reorder'}>
                        <Icon name="sort" />
                    </DragHandle>
                </SortableItem>
            ))}
        </SortableList>
    )
}
