// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('wxt/browser', () => ({ browser: { runtime: { getURL: (value: string) => value } } }))
vi.mock('../../src/features/Changelog', () => ({ Changelog: () => null }))
vi.mock('../../src/features/bookmarks/BookmarksPanel', () => ({ BookmarksPanel: () => null }))
vi.mock('../../src/features/trends/ItemTrends', () => ({ ItemTrends: () => null }))
vi.mock('../../src/features/HistoryPanel', () => ({ HistoryPanel: () => null }))
vi.mock('../../src/features/PinnedPanel', () => ({ PinnedPanel: () => null }))
vi.mock('../../src/features/panel/AboutPanel', () => ({ AboutPanel: () => null }))
vi.mock('../../src/components/FlashMessages', () => ({ FlashMessages: () => null }))
import { ContentApp } from '../../src/app/ContentApp'
import { usePanelStore } from '../../src/stores/panel'
afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
    document.body.style.cssText = ''
})
it('switches dock sides, restores original page padding and retains the preference', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    usePanelStore.setState({ dock: 'right', collapsed: false, page: 'bookmarks' })
    document.body.style.paddingLeft = '11px'
    document.body.style.paddingRight = '12px'
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    try {
        await act(async () => root.render(<ContentApp />))
        expect(document.body.style.paddingRight).toBe('400px')
        await act(async () => usePanelStore.getState().setDock('left'))
        expect(document.body.style.paddingRight).toBe('12px')
        expect(document.body.style.paddingLeft).toBe('400px')
        expect(container.querySelector('aside')!.classList.contains('bt-dock-left')).toBe(true)
        expect(localStorage.getItem('bt-panel-dock')).toBe('left')
        expect(
            container.querySelector('[aria-label="Collapse Better Trading"]')!.textContent
        ).toContain('‹')
        await act(async () => usePanelStore.getState().toggleCollapsed())
        expect(document.body.style.paddingLeft).toBe('11px')
        expect(
            container.querySelector('[aria-label="Expand Better Trading"]')!.textContent
        ).toContain('›')
        await act(async () => usePanelStore.getState().toggleCollapsed())
        expect(document.body.style.paddingLeft).toBe('400px')
        await act(async () => usePanelStore.getState().setDock('right'))
        expect(document.body.style.paddingLeft).toBe('11px')
        expect(document.body.style.paddingRight).toBe('400px')
    } finally {
        await act(async () => root.unmount())
        expect(document.body.style.paddingRight).toBe('12px')
        container.remove()
    }
})
