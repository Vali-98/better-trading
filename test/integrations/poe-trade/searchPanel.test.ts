// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { recommendTitle, searchedStats } from '../../../src/integrations/poe-trade/searchPanel'

afterEach(() => {
    document.body.innerHTML = ''
})

function titleSearch(item: string, category = '', rarity = '') {
    return `<div class="search-bar"><div class="search-left">${item}</div></div>
        <div class="search-advanced-items"><div class="filter-group">
            <div class="filter-property">${category}</div>
            <div class="filter-property">${rarity}</div>
        </div></div>`
}

it('recommends typed item text without a search-panel wrapper', () => {
    document.body.innerHTML = titleSearch(
        '<div class="multiselect"><input class="multiselect__input" value="  Heavy Belt  "></div>'
    )
    expect(recommendTitle()).toBe('Heavy Belt')
})

it('recommends the selected item with an empty input', () => {
    document.body.innerHTML = `<div class="search-panel">${titleSearch(
        '<div class="multiselect"><span class="multiselect__single"> Mageblood Heavy Belt </span><input class="multiselect__input" value=""></div>'
    )}</div>`
    expect(recommendTitle()).toBe('Mageblood Heavy Belt')
})

it('prefers typed item text over an existing selection and category fallback', () => {
    document.body.innerHTML = titleSearch(
        '<div class="multiselect"><span class="multiselect__single">Mageblood Heavy Belt</span><input value="Leather Belt"></div>',
        '<input value="Belt">',
        '<input value="Unique">'
    )
    expect(recommendTitle()).toBe('Leather Belt')
})

it('falls back to selected category and rarity labels instead of dropdown search text', () => {
    document.body.innerHTML = titleSearch(
        '<input value="  ">',
        '<div class="multiselect"><span class="multiselect__single"> Belt </span><input value="search categories"></div>',
        '<div class="multiselect"><span class="multiselect__single"> Unique </span><input value=""></div>'
    )
    expect(recommendTitle()).toBe('Belt (Unique)')
})

it('preserves the input-based category and rarity fallback', () => {
    document.body.innerHTML = titleSearch('', '<input value="Belt">', '<input value="Unique">')
    expect(recommendTitle()).toBe('Belt (Unique)')
})

it('omits Any rarity from the category fallback', () => {
    document.body.innerHTML = titleSearch(
        '',
        '<span class="multiselect__single">Belt</span>',
        '<span class="multiselect__single">Any</span>'
    )
    expect(recommendTitle()).toBe('Belt')
})

it('does not recommend a title for Any category and rarity', () => {
    document.body.innerHTML = titleSearch('', '<input value="Any">', '<input value="Any">')
    expect(recommendTitle()).toBe('')
})

it('returns an empty title when the search controls are absent', () => {
    document.body.innerHTML = '<input value="Unrelated extension input">'
    expect(recommendTitle()).toBe('')
})

it('includes pseudo stat filters in result highlighting', () => {
    document.body.innerHTML =
        '<div class="search-advanced-pane"><div class="filter-group-body"><div class="filter"><div class="filter-title"><i class="mutate-type">pseudo</i><span>+# to Strength</span></div></div><div class="filter"><div class="filter-title"><i class="mutate-type">explicit</i><span>+# to maximum Life</span></div></div></div></div>'
    expect(searchedStats()).toEqual(['+# to strength', '+# to maximum life'])
})

it('ignores ordinary field headings when collecting selected stat filters', () => {
    document.body.innerHTML =
        '<div class="search-advanced-pane"><div class="filter-group-body"><div class="filter"><div class="filter-title">Damage</div></div><div class="filter"><div class="filter-title">Strength</div></div><div class="filter"><div class="filter-title"><i class="mutate-type mutate-type-explicit">explicit</i> <span>+#% to Cold Resistance</span></div></div></div></div>'
    expect(searchedStats()).toEqual(['+#% to cold resistance'])
})
