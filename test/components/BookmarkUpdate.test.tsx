// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://www.pathofexile.com/trade"}
import { Blob as NodeBlob } from 'node:buffer'
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
const stored = vi.hoisted(() => new Map<string, unknown>())
vi.mock('wxt/browser', () => ({
    browser: {
        runtime: { sendMessage: vi.fn() },
        storage: {
            local: {
                get: async (key: string) => ({ [key]: stored.get(key) }),
                set: async (values: Record<string, unknown>) => {
                    for (const [key, value] of Object.entries(values)) stored.set(key, value)
                },
            },
        },
    },
}))
vi.mock('../../src/features/liveSearch/BookmarkLiveAction', () => ({
    BookmarkLiveAction: () => null,
}))
vi.mock('../../src/components/Sortable', () => ({
    SortableList: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    SortableItem: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    DragHandle: () => null,
}))
import { browser } from 'wxt/browser'
import { createTradeWriter } from '../../src/lib/bookmarks/tradeChanges'
import { FolderView } from '../../src/features/bookmarks/components/FolderView'
import { getTrades, saveTrades } from '../../src/lib/bookmarks/storage'
import { readEncodedSearchQuery } from '../../src/integrations/poe-trade/encodedQuery'
afterEach(() => {
    vi.unstubAllGlobals()
    stored.clear()
})
it('updates the existing trade and its rendered link with the overriding q query', async () => {
    const writer = createTradeWriter()
    vi.mocked(browser.runtime.sendMessage).mockImplementation((async (request: any) => ({
        ok: true,
        trades: await writer(request.folderId, request.change),
    })) as typeof browser.runtime.sendMessage)
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('Blob', NodeBlob)
    const query = {
        type: 'Abyss Jewel',
        stats: [{ type: 'and', filters: [{ id: 'explicit.life', value: { min: 29 } }] }],
    }
    history.replaceState(
        null,
        '',
        '/trade/search/Covens/old-search?q=' + encodeURIComponent(JSON.stringify({ query }))
    )
    await saveTrades('folder', [
        {
            id: 'existing',
            title: 'Abyss Jewel',
            completedAt: null,
            location: { version: '1', type: 'search', slug: 'old-search' },
        },
    ])
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    try {
        await act(async () =>
            root.render(
                <QueryClientProvider client={client}>
                    <FolderView
                        folder={{
                            id: 'folder',
                            title: 'arc hiero',
                            version: '1',
                            archivedAt: null,
                            icon: null,
                        }}
                        expanded
                        onToggle={() => {}}
                        onEdit={() => {}}
                        onArchive={() => {}}
                        onRemove={async () => {}}
                    />
                </QueryClientProvider>
            )
        )
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 30))
        })
        const update = Array.from(container.querySelectorAll('button')).find(
            (button) => button.textContent === 'Update trade location'
        )!
        expect(update).toBeDefined()
        await act(async () => {
            update.click()
            await new Promise((resolve) => setTimeout(resolve, 40))
        })
        const trades = await getTrades('folder')
        expect(container.querySelector('[role="alert"]')?.textContent).toBeUndefined()
        expect(trades[0].id).toBe('existing')
        expect(readEncodedSearchQuery(trades[0].location.slug)).toEqual(query)
        const link = Array.from(container.querySelectorAll('a')).find(
            (link) => link.textContent?.trim() === 'Abyss Jewel'
        )!
        expect(link.href).toContain(trades[0].location.slug)
        expect(link.href).not.toContain('old-search')
        expect(link.href).not.toContain('?q=')
    } finally {
        await act(async () => root.unmount())
        client.clear()
        container.remove()
    }
})
