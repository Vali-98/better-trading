import { createSearchInputs, placeSearchWarning } from '../integrations/poe-trade/searchInputs'
import { subscribePageUpdates } from './page/updates'
import { reportIntegrationIssue } from '../integrations/diagnostics'
import { decorateMetaTags, restoreMetaTags } from '../integrations/poe-trade/metaTags'
import { startSearchFocusShortcuts } from './searchFocusShortcuts'
import { consumeSearchShortcuts } from './searchShortcuts'
import { useSettingsStore } from '../stores/settings'
import searchEnhancementsCss from '../styles/searchEnhancements.css?inline'

export function startSearchEnhancements() {
    let stopped = false
    const style = document.createElement('style')
    style.textContent = searchEnhancementsCss
    document.head.append(style)

    const searchInputs = createSearchInputs()
    const rememberInput = searchInputs.remember
    const rememberInputs = searchInputs.refresh
    rememberInputs()
    const onFocus = (event: Event) => {
        if (event.target instanceof HTMLInputElement) {
            rememberInput(event.target)
            if (searchInputs.kind(event.target) === 'item') selectedItem(event.target, true)
        }
    }
    document.addEventListener('focus', onFocus, true)
    const stopFocusShortcuts = startSearchFocusShortcuts((statSearch) =>
        searchInputs.find(statSearch ? 'stat' : 'item')
    )

    let scheduled: ReturnType<typeof setTimeout> | undefined
    const process = () => {
        scheduled = undefined
        const { disabled } = useSettingsStore.getState()
        try {
            if (disabled.includes('coloured-meta-tags')) restoreMetaTags()
            else decorateMetaTags()
        } catch {
            reportIntegrationIssue('enhancers', 'Meta tag decoration failed')
        }
    }
    const schedule = () => {
        if (scheduled === undefined) scheduled = setTimeout(process, 0)
    }
    const stopPageUpdates = subscribePageUpdates(({ mutations }) => {
        for (const mutation of mutations) {
            if (
                mutation.type === 'attributes' &&
                mutation.attributeName === 'placeholder' &&
                mutation.target instanceof HTMLInputElement
            )
                rememberInput(mutation.target, mutation.oldValue ?? '')
        }
        rememberInputs()
        schedule()
    }, 'Search decoration updates')
    const warning = document.createElement('div')
    warning.className = 'bt-search-shortcut-warning'
    warning.setAttribute('role', 'status')
    warning.setAttribute('aria-live', 'polite')
    warning.hidden = true
    const showWarnings = (input: HTMLInputElement, messages: string[]) => {
        const text = messages.join(' ')
        if (warning.textContent !== text) warning.textContent = text
        warning.hidden = !text
        if (text) placeSearchWarning(input, warning)
    }
    const forwarded = new WeakSet<Event>()
    const startsNewText = new WeakMap<HTMLInputElement, boolean>()
    const onBeforeInput = (event: InputEvent) => {
        const input = event.target
        if (!(input instanceof HTMLInputElement)) return
        rememberInput(input)
        if (searchInputs.kind(input) !== 'item') return
        if (event.isComposing && startsNewText.has(input)) return
        startsNewText.set(
            input,
            !input.value ||
                (input.selectionStart === 0 && input.selectionEnd === input.value.length)
        )
    }
    const notifyInput = (input: HTMLInputElement) => {
        const event = new Event('input', { bubbles: true })
        forwarded.add(event)
        input.dispatchEvent(event)
    }
    const selections = new WeakMap<HTMLInputElement, string>()
    const selectedItem = (input: HTMLInputElement, rememberOnly = false) => {
        const label = input
            .closest('.multiselect')
            ?.querySelector('.multiselect__single')
            ?.textContent?.trim()
        if (label) selections.set(input, label)
        const selected = selections.get(input)
        if (rememberOnly) return selected
        if (selected && (input.value.trim() === selected || input.value.startsWith(selected + ' ')))
            return selected
        selections.delete(input)
        return undefined
    }
    const notifyShortcut = (input: HTMLInputElement) => {
        const selected = selectedItem(input)
        if (selected && input.value.trim() === selected) input.value = selected
        notifyInput(input)
        if (!selected || input.value !== selected) return
        queueMicrotask(() => {
            if (stopped || !input.isConnected || input.value !== selected) return
            const option = Array.from(
                input
                    .closest('.multiselect')
                    ?.querySelectorAll<HTMLElement>('.multiselect__option') ?? []
            ).find((option) => option.textContent?.trim() === selected)
            if (option && !option.classList.contains('multiselect__option--selected'))
                option.click()
        })
    }
    const onInput = (event: Event) => {
        if (forwarded.has(event)) return
        const input = event.target
        if (!(input instanceof HTMLInputElement)) return
        rememberInput(input)
        const kind = searchInputs.kind(input)
        const setting =
            kind === 'item'
                ? 'default-search-filter-tilde'
                : kind === 'stat'
                  ? 'default-stat-filter-tilde'
                  : undefined
        if (event instanceof InputEvent && event.isComposing) return
        const freshText = startsNewText.get(input)
        startsNewText.delete(input)
        // Remember a locked item before consuming a token or the site hides it
        // while the user types the next shortcut character.
        if (kind === 'item') selectedItem(input)
        if (
            setting === 'default-search-filter-tilde' &&
            !useSettingsStore.getState().disabled.includes('search-filter-shortcuts') &&
            consumeSearchShortcuts(input, (messages) => showWarnings(input, messages))
        ) {
            event.stopImmediatePropagation()
            notifyShortcut(input)
            return
        }
        if (
            !setting ||
            !input.value ||
            input.value.startsWith(' ') ||
            input.value.startsWith('~') ||
            (kind === 'item' &&
                (freshText === false ||
                    (!(event instanceof InputEvent) && !(event instanceof CompositionEvent)) ||
                    (event instanceof InputEvent &&
                        event.inputType === 'insertText' &&
                        !!event.data &&
                        (input.value.length > event.data.length || !event.data.trim())))) ||
            (kind === 'item' && !!selectedItem(input)) ||
            useSettingsStore.getState().disabled.includes(setting)
        )
            return
        const start = input.selectionStart
        const end = input.selectionEnd
        const direction = input.selectionDirection
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        setter?.call(input, `~${input.value}`)
        if (start !== null && end !== null)
            input.setSelectionRange(start + 1, end + 1, direction ?? undefined)
        event.stopImmediatePropagation()
        notifyInput(input)
    }
    let suppressEnter = false
    const suppressEnterEvent = (event: KeyboardEvent) => {
        if (event.key !== 'Enter' || !suppressEnter) return
        event.preventDefault()
        event.stopImmediatePropagation()
    }
    const onKeyUp = (event: KeyboardEvent) => {
        suppressEnterEvent(event)
        if (event.key === 'Enter') suppressEnter = false
    }
    const onBlur = () => {
        suppressEnter = false
    }
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Enter') return
        if (suppressEnter && event.repeat) {
            suppressEnterEvent(event)
            return
        }
        suppressEnter = false
        if (
            event.isComposing ||
            event.defaultPrevented ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey
        )
            return
        const input = event.target
        if (!(input instanceof HTMLInputElement)) return
        rememberInput(input)
        if (
            searchInputs.kind(input) !== 'item' ||
            useSettingsStore.getState().disabled.includes('search-filter-shortcuts')
        )
            return
        if (!consumeSearchShortcuts(input, (messages) => showWarnings(input, messages), true))
            return
        suppressEnter = true
        suppressEnterEvent(event)
        notifyShortcut(input)
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keypress', suppressEnterEvent, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', onBlur)
    document.addEventListener('input', onInput, true)
    document.addEventListener('beforeinput', onBeforeInput, true)
    document.addEventListener('compositionend', onInput, true)
    const unsubscribe = useSettingsStore.subscribe(schedule)
    process()
    return () => {
        stopped = true
        clearTimeout(scheduled)
        stopPageUpdates()
        stopFocusShortcuts()
        window.removeEventListener('keydown', onKeyDown, true)
        window.removeEventListener('keypress', suppressEnterEvent, true)
        window.removeEventListener('keyup', onKeyUp, true)
        window.removeEventListener('blur', onBlur)
        document.removeEventListener('focus', onFocus, true)
        document.removeEventListener('input', onInput, true)
        document.removeEventListener('beforeinput', onBeforeInput, true)
        document.removeEventListener('compositionend', onInput, true)
        warning.remove()
        unsubscribe()
        restoreMetaTags()
        style.remove()
    }
}
