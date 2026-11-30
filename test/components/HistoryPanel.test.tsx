// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
vi.mock('../../src/lib/history', () => ({
    getHistory: vi.fn(async () => [
        {
            id: 'one',
            title: 'Mageblood',
            filters: [
                'Leftmost 4 Magic Utility Flask constantly applies its Flask Effect to you',
                'Price (≤100)',
            ],
            version: '1',
            type: 'search',
            league: 'Standard',
            slug: 'saved',
            createdAt: '2026-11-30T00:00:00Z',
        },
    ]),
}))
vi.mock('../../src/lib/storage', () => ({ setValue: vi.fn() }))
import { HistoryPanel } from '../../src/features/HistoryPanel'
it('renders item names and filter subtitles as separate elements', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    try {
        await act(async () =>
            root.render(
                <QueryClientProvider client={client}>
                    <HistoryPanel />
                </QueryClientProvider>
            )
        )
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 20))
        })
        const link = container.querySelector('.bt-history-link')!
        expect(link.firstChild?.textContent).toBe('Mageblood')
        expect(
            Array.from(
                link.querySelectorAll('.bt-history-filters > li'),
                (item) => item.textContent
            )
        ).toEqual([
            'Leftmost 4 Magic Utility Flask constantly applies its Flask Effect to you',
            'Price (≤100)',
        ])
        expect(link.querySelectorAll('small')).toHaveLength(1)
    } finally {
        await act(async () => root.unmount())
        client.clear()
        container.remove()
        vi.unstubAllGlobals()
    }
})
