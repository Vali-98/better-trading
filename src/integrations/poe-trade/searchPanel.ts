export function recommendTitle() {
    const item = document.querySelector('.search-bar .search-left')
    const name =
        item?.querySelector<HTMLInputElement>('input')?.value.trim() ||
        item?.querySelector('.multiselect__single')?.textContent?.trim() ||
        ''
    const readFilter = (index: number) => {
        const filter = document.querySelector(
            `.search-advanced-items .filter-group:nth-of-type(1) .filter-property:nth-of-type(${index})`
        )
        return (
            filter?.querySelector('.multiselect__single')?.textContent?.trim() ||
            filter?.querySelector<HTMLInputElement>('input')?.value.trim() ||
            ''
        )
    }
    const category = readFilter(1)
    const rarity = readFilter(2)
    return (
        name ||
        (category === 'Any' ? '' : category) +
            (category && rarity && rarity !== 'Any' ? ` (${rarity})` : '')
    )
}
export function searchedStats() {
    return [
        ...new Set(
            Array.from(
                document.querySelectorAll(
                    '.search-advanced-pane .filter-group-body .filter:not(.disabled) .filter-title'
                ),
                (node) => {
                    const type = node
                        .querySelector('.mutate-type')
                        ?.textContent?.trim()
                        .toLowerCase()
                    if (!type) return ''
                    const value = (
                        node.querySelector(':scope > span')?.textContent ??
                        node.textContent ??
                        ''
                    )
                        .trim()
                        .toLowerCase()
                    return value
                        .replace(/^\((?:pseudo|psuedo|enchant)\)\s*/, '')
                        .replace(/^(?:pseudo|psuedo|enchant)\s+/, '')
                }
            ).filter(Boolean)
        ),
    ]
}

// Stable user-visible filter state; exclude extension decoration attributes.
export function statFilterState() {
    return JSON.stringify(
        Array.from(
            document.querySelectorAll<HTMLElement>(
                '.search-advanced-pane .filter-group-body .filter'
            )
        )
            .filter((filter) => filter.querySelector('.filter-title .mutate-type'))
            .map((filter) => [
                filter.querySelector('.filter-title')?.textContent?.trim(),
                filter.classList.contains('disabled'),
                Array.from(filter.querySelectorAll('input,select'), (input) =>
                    input instanceof HTMLInputElement
                        ? [input.value, input.checked]
                        : (input as HTMLSelectElement).value
                ),
            ])
    )
}
