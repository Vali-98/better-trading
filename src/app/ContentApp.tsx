import { ItemTrends } from '../features/trends/ItemTrends'
import { useEffect, useState } from 'react'
import { FlashMessages } from '../components/FlashMessages'
import { BookmarksPanel } from '../features/bookmarks/BookmarksPanel'
import { Changelog } from '../features/Changelog'
import { HistoryPanel } from '../features/HistoryPanel'
import { AboutPanel } from '../features/panel/AboutPanel'
import { PanelHeader } from '../features/panel/PanelHeader'
import { PanelNavigation } from '../features/panel/PanelNavigation'
import { PinnedPanel } from '../features/PinnedPanel'
import { usePanelStore } from '../stores/panel'
import { FeatureBoundary } from '../components/FeatureBoundary'

export function ContentApp() {
    const { page, collapsed, dock, setPage, toggleCollapsed } = usePanelStore()
    const [about, setAbout] = useState(false)
    useEffect(() => {
        const property = dock === 'left' ? 'paddingLeft' : 'paddingRight'
        const previous = document.body.style[property]
        if (!collapsed) document.body.style[property] = '400px'
        return () => {
            document.body.style[property] = previous
        }
    }, [collapsed, dock])
    return (
        <>
            <aside
                aria-label="Better Trading"
                className={`bt-panel bt-dock-${dock} ${collapsed ? 'collapsed' : ''} ${!collapsed && !about && page === 'bookmarks' ? 'bt-panel-bookmarks' : ''}`}>
                <PanelHeader
                    dock={dock}
                    collapsed={collapsed}
                    about={about}
                    onToggleCollapsed={toggleCollapsed}
                    onCloseAbout={() => setAbout(false)}
                    onToggleAbout={() => setAbout(!about)}
                />
                {!collapsed && (
                    <>
                        <FeatureBoundary name="Changelog">
                            <Changelog />
                        </FeatureBoundary>
                        {!about && (
                            <PanelNavigation
                                page={page}
                                onSelect={(nextPage) => {
                                    setPage(nextPage)
                                    setAbout(false)
                                }}
                            />
                        )}
                        <FeatureBoundary key={about ? 'about' : page} name={about ? 'About' : page}>
                            {about ? <AboutPanel /> : <CurrentPanel page={page} />}
                        </FeatureBoundary>
                    </>
                )}
                <FlashMessages />
            </aside>
        </>
    )
}

function CurrentPanel({ page }: { page: ReturnType<typeof usePanelStore.getState>['page'] }) {
    if (page === 'bookmarks')
        return (
            <div className="bt-bookmarks-body">
                <div className="bt-bookmarks-scroll">
                    <FeatureBoundary name="Bookmarks">
                        <BookmarksPanel />
                    </FeatureBoundary>
                </div>
                <FeatureBoundary name="Item trends">
                    <ItemTrends />
                </FeatureBoundary>
            </div>
        )
    if (page === 'history') return <HistoryPanel />
    return <PinnedPanel />
}
