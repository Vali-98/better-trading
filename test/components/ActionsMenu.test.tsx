// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ActionsMenu } from '../../src/components/ActionsMenu'

it('dismisses outside a shadow-root menu, preserves inside actions, and cleans up listeners', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const host = document.createElement('div')
    document.body.append(host)
    const shadow = host.attachShadow({ mode: 'open' })
    const container = document.createElement('div')
    shadow.append(container)
    const root = createRoot(container)
    const action = vi.fn()
    const remove = vi.spyOn(document, 'removeEventListener')
    const pointer = (node: Element) =>
        node.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }))
    try {
        await act(async () =>
            root.render(
                <>
                    <ActionsMenu label="Folder actions">
                        <button onClick={action}>Edit</button>
                    </ActionsMenu>
                    <ActionsMenu label="Other folder">
                        <button>Archive</button>
                    </ActionsMenu>
                    <button className="outside">Outside</button>
                </>
            )
        )
        const [menu, other] = Array.from(shadow.querySelectorAll('details'))
        menu.open = true
        pointer(menu.querySelector('button')!)
        expect(menu.open).toBe(true)
        await act(async () => menu.querySelector('button')!.click())
        expect(action).toHaveBeenCalledOnce()
        pointer(shadow.querySelector('.outside')!)
        expect(menu.open).toBe(false)
        menu.open = true
        pointer(other.querySelector('summary')!)
        expect(menu.open).toBe(false)
        other.open = true
        pointer(document.body)
        expect(other.open).toBe(false)
        menu.open = true
        menu.querySelector('button')!.focus()
        menu.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true })
        )
        expect(menu.open).toBe(false)
        expect(shadow.activeElement).toBe(menu.querySelector('summary'))
    } finally {
        await act(async () => root.unmount())
        expect(remove.mock.calls.some(([type]) => type === 'pointerdown')).toBe(true)
        expect(remove.mock.calls.some(([type]) => type === 'keydown')).toBe(true)
        host.remove()
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    }
})
