import type { TradeChange } from '../../../lib/bookmarks/tradeChanges'
import { bookmarkUrl } from '../../../integrations/poe-trade/navigation'
import { BookmarkLiveAction } from '../../liveSearch/BookmarkLiveAction'
import { useRef, useState } from 'react'
import { Collapsible } from '../../../components/Collapsible'
import { Dialog } from '../../../components/Dialog'
import { serialize } from '../../../lib/bookmarks/export'
import { snapshotBookmarkLocation } from '../../../integrations/poe-trade/bookmarkSnapshot'
import { type Folder, type Trade } from '../../../lib/bookmarks/storage'
import { recommendTitle } from '../../../integrations/poe-trade/searchPanel'
import { reordered } from '../bookmarkUtils'
import { useFolderTrades } from '../hooks/useFolderTrades'
import { FolderHeader } from './FolderHeader'
import { TradeEditorDialog } from './TradeEditorDialog'
import { TradeList } from './TradeList'
import { recordSubmittedSearch } from '../../../lib/submittedSearches'

type Props = {
    folder: Folder
    expanded: boolean
    onToggle: () => void
    onEdit: () => void
    onArchive: () => void
    onRemove: () => Promise<void>
}

export function FolderView({ folder, expanded, onToggle, onEdit, onArchive, onRemove }: Props) {
    const [deleteFolder, setDeleteFolder] = useState(false)
    const [draftIsNew, setDraftIsNew] = useState(false)
    const [draft, setDraft] = useState<Trade | null>(null)
    const [deleting, setDeleting] = useState<Trade | null>(null)
    const [exported, setExported] = useState<string | null>(null)
    const [error, setError] = useState('')
    const [capturing, setCapturing] = useState(false)
    const captureLock = useRef(false)
    const { client, queryKey, trades, mutation, reorderMutation } = useFolderTrades(folder.id)
    const items = trades.data ?? []
    const save = (change: TradeChange, onSuccess?: () => void) =>
        mutation.mutate(change, { onSuccess })
    const update = (
        trade: Trade,
        changes: Partial<Pick<Trade, 'title' | 'location' | 'completedAt'>>
    ) => save({ type: 'patch', id: trade.id, changes })
    const capture = async (apply: (location: Trade['location']) => void) => {
        if (captureLock.current || mutation.isPending || reorderMutation.isPending) return
        captureLock.current = true
        setCapturing(true)
        setError('')
        try {
            const location = await snapshotBookmarkLocation()
            if (location.version !== folder.version)
                throw new Error('Use a search for the same game as this folder.')
            apply(location)
        } catch (cause) {
            setError(
                cause instanceof Error ? cause.message : 'Unable to capture the current search.'
            )
        } finally {
            captureLock.current = false
            setCapturing(false)
        }
    }
    const updateLocation = (trade: Trade) => {
        void capture((location) => update(trade, { location }))
    }
    const moveUp = (trade: Trade) => save({ type: 'move-up', id: trade.id })
    const register = () => {
        void capture((location) => {
            setDraftIsNew(true)
            setDraft({
                id: crypto.randomUUID(),
                title: recommendTitle(),
                location,
                completedAt: null,
            })
        })
    }
    return (
        <div className="bt-folder">
            <FolderHeader
                folder={folder}
                expanded={expanded}
                onToggle={onToggle}
                onEdit={onEdit}
                onArchive={onArchive}
                onDelete={() => setDeleteFolder(true)}
                onExport={() => setExported(serialize(folder, items))}
                canExport={Boolean(trades.data)}
                liveAction={!folder.archivedAt && <BookmarkLiveAction trades={items} folder />}
            />
            <Collapsible open={expanded && !folder.archivedAt}>
                <div className="bt-folder-body">
                    <TradeList
                        onVisit={(url) => recordSubmittedSearch(client, url)}
                        trades={items}
                        onMove={(from, to) => {
                            const next = reordered(items, from, to)
                            client.setQueryData(queryKey, next)
                            reorderMutation.mutate({
                                type: 'reorder',
                                ids: next.map((trade) => trade.id),
                            })
                        }}
                        onComplete={(trade) =>
                            update(trade, {
                                completedAt: trade.completedAt ? null : new Date().toISOString(),
                            })
                        }
                        onEdit={(trade) => {
                            setDraftIsNew(false)
                            setDraft({ ...trade })
                        }}
                        onCopy={(trade) => {
                            const url = bookmarkUrl(trade)
                            if (!url)
                                return setError(
                                    'This link is invalid or no league is available. Open a valid search and use Update trade location.'
                                )
                            void navigator.clipboard
                                .writeText(url)
                                .catch(() => setError('Unable to access clipboard.'))
                        }}
                        onLocation={updateLocation}
                        onMoveUp={moveUp}
                        onDelete={setDeleting}
                    />
                    <button
                        className="bt-button bt-register-trade"
                        disabled={!trades.data || mutation.isPending || capturing}
                        onClick={register}>
                        Register Current Trade
                    </button>
                    {(trades.error || mutation.error) && (
                        <p role="alert">Unable to load or update this folder.</p>
                    )}
                    {error && <p role="alert">{error}</p>}
                    {draft && (
                        <TradeEditorDialog
                            trade={draft}
                            saving={mutation.isPending}
                            onChange={setDraft}
                            onSave={() =>
                                save(
                                    draftIsNew
                                        ? { type: 'create', trade: draft }
                                        : {
                                              type: 'patch',
                                              id: draft.id,
                                              changes: { title: draft.title },
                                          },
                                    () => setDraft(null)
                                )
                            }
                            onClose={() => setDraft(null)}
                        />
                    )}
                    {deleting && (
                        <Dialog title="Delete trade" close={() => setDeleting(null)}>
                            <p>Delete {deleting.title}?</p>
                            <button
                                className="bt-button"
                                onClick={() =>
                                    save({ type: 'remove', id: deleting.id }, () =>
                                        setDeleting(null)
                                    )
                                }>
                                Delete
                            </button>
                        </Dialog>
                    )}
                </div>
            </Collapsible>
            {exported && (
                <Dialog title="Export folder" close={() => setExported(null)}>
                    <textarea
                        aria-label="Exported folder"
                        readOnly
                        value={exported}
                        onFocus={(event) => event.target.select()}
                    />
                </Dialog>
            )}
            {deleteFolder && (
                <Dialog title="Delete folder" close={() => setDeleteFolder(false)}>
                    <p>Delete {folder.title} and all its trades?</p>
                    <button
                        className="bt-button"
                        onClick={() =>
                            void onRemove().catch(() => setError('Unable to delete folder.'))
                        }>
                        Delete folder
                    </button>
                </Dialog>
            )}
        </div>
    )
}
