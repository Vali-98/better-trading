import { readEncodedSearchQuery } from './encodedQuery'
import { recommendTitle } from './searchPanel'
import type { TradeStat } from './tradeStats'

function number(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}
export function formatStatValue(text: string, value: unknown): string {
    const count = (text.match(/#/g) ?? []).length
    if (
        Array.isArray(value) &&
        value.length === count &&
        value.every((value) => number(value) !== undefined)
    ) {
        let index = 0
        return text.replace(/#/g, () => String(value[index++]))
    }
    const data = record(value)
    const option = data.option ?? (typeof value === 'boolean' ? value : undefined)
    if (option !== undefined && option !== null && option !== '' && option !== 'any') {
        const raw = String(option)
        const display = /^(true|yes)$/i.test(raw)
            ? 'Yes'
            : /^(false|no)$/i.test(raw)
              ? 'No'
              : label(raw)
        return `${text}: ${display}`
    }
    const min = number(data.min)
    const max = number(data.max)
    const exact = number(value) ?? (min !== undefined && min === max ? min : undefined)
    const bounds =
        exact !== undefined
            ? String(exact)
            : min !== undefined && max !== undefined
              ? `${min}–${max}`
              : min !== undefined
                ? `≥${min}`
                : max !== undefined
                  ? `≤${max}`
                  : undefined
    if (bounds === undefined) return text
    // min/max bound a stat's searchable value, not individual '#' tokens.
    if (count !== 1) return `${text} (${bounds})`
    if (exact !== undefined && exact >= 0) return text.replace('#', bounds)
    return text.replace(/\+#|#/, bounds)
}

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {}
}
const labels: Record<string, string> = {
    ilvl: 'Item level',
    ar: 'Armour',
    ev: 'Evasion',
    es: 'Energy shield',
    pdps: 'Physical DPS',
    edps: 'Elemental DPS',
    dps: 'DPS',
    aps: 'Attacks per second',
}
function label(key: string) {
    const text = labels[key] ?? key.replace(/_/g, ' ')
    return text.charAt(0).toUpperCase() + text.slice(1)
}
function meaningful(value: unknown): boolean {
    if (value === null || value === undefined || value === '' || value === 'any') return false
    if (Array.isArray(value)) return value.some(meaningful)
    if (typeof value === 'object')
        return Object.entries(record(value)).some(
            ([key, value]) => key !== 'disabled' && meaningful(value)
        )
    return true
}

export function historySearchSummary(
    search: { slug: string; type: string },
    current = false,
    catalog: TradeStat[] = [],
    submittedQuery?: Record<string, unknown>
): { title: string; filters: string[] } {
    const fallback = search.type === 'exchange' ? 'Currency exchange' : 'Item search'
    try {
        const query = submittedQuery ?? readEncodedSearchQuery(search.slug)
        let item = [query?.name, query?.type, query?.term]
            .filter((value): value is string => typeof value === 'string' && !!value.trim())
            .join(' · ')
        if (!item && current && !query) item = recommendTitle()
        const filters: string[] = []
        for (const group of Object.values(record(query?.filters))) {
            const data = record(group)
            if (data.disabled === true) continue
            for (const [key, value] of Object.entries(record(data.filters)))
                if (meaningful(value)) filters.push(formatStatValue(label(key), value))
        }
        const stats = (Array.isArray(query?.stats) ? query.stats : []).flatMap((group) => {
            const data = record(group)
            return data.disabled === true || !Array.isArray(data.filters)
                ? []
                : data.filters.filter((filter) => record(filter).disabled !== true)
        })
        if (stats.length) {
            const visible = current
                ? Array.from(
                      document.querySelectorAll(
                          '.search-advanced-pane .filter-group-body .filter:not(.disabled) .filter-title'
                      )
                  )
                      .filter((node) => node.querySelector('.mutate-type'))
                      .map((node) =>
                          (
                              node.querySelector(':scope > span')?.textContent ??
                              node.textContent?.replace(
                                  /^(explicit|implicit|pseudo|enchant|crafted|fractured)\s*/i,
                                  ''
                              ) ??
                              ''
                          ).trim()
                      )
                      .filter(Boolean)
                : []
            const names = new Map(catalog.map((stat) => [stat.id, stat.text]))
            filters.push(
                ...stats.map((stat, index) =>
                    formatStatValue(
                        names.get(String(record(stat).id)) ??
                            (visible.length === stats.length ? visible[index] : 'Stat filters'),
                        record(stat).value
                    )
                )
            )
        }
        const title = item || fallback
        return {
            title: title.length > 200 ? title.slice(0, 199) + '…' : title,
            filters: [...new Set(filters)],
        }
    } catch {
        return { title: fallback, filters: [] }
    }
}

export function historySearchTitle(
    search: { slug: string; type: string },
    current = false,
    catalog: TradeStat[] = []
) {
    return historySearchSummary(search, current, catalog).title
}
