import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

export function ActionsMenu({ label, children }: { label: string; children: ReactNode }) {
    const ref = useRef<HTMLDetailsElement>(null)
    useEffect(() => {
        const menu = ref.current!
        const document = menu.ownerDocument
        const dismiss = (event: Event) => {
            // The extension lives in a shadow root: event.target is retargeted
            // to its host outside that root, even for clicks inside the menu.
            if (menu.open && !event.composedPath().includes(menu)) menu.open = false
        }
        const escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && menu.open) {
                menu.open = false
                menu.querySelector('summary')?.focus()
            }
        }
        document.addEventListener('pointerdown', dismiss, true)
        document.addEventListener('keydown', escape, true)
        return () => {
            document.removeEventListener('pointerdown', dismiss, true)
            document.removeEventListener('keydown', escape, true)
        }
    }, [])
    return (
        <details className="bt-menu" ref={ref}>
            <summary aria-label={label}>
                <Icon name="options" />
            </summary>
            <div>{children}</div>
        </details>
    )
}
