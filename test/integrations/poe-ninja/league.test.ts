import { expect, it } from 'vitest'
import { economyLeague, economyLeagueSlug } from '../../../src/integrations/poe-ninja/league'
import { economyItemUrl } from '../../../src/integrations/poe-ninja/links'

it.each([
    ['poe2/Forbidden%20Rites', 'Forbidden Rites'],
    ['poe2/Forbidden Rites', 'Forbidden Rites'],
    ['Allflame', 'Allflame'],
    ['xbox/Allflame', undefined],
    ['sony/Standard', undefined],
    ['bad%zz', undefined],
])('normalizes trade league %s', (input, expected) => {
    expect(economyLeague(input)).toBe(expected)
})
it('preserves PoE 1 league slugs', () => {
    expect(economyLeagueSlug('Hardcore Keepers', '1')).toBe('hardcore-keepers')
})

it.each([
    ['Conquerors of Wraeclast', 'conquerorsofwraeclast'],
    ['HC Conquerors of Wraeclast', 'hcconquerorsofwraeclast'],
    ['Forbidden Rites', 'forbiddenrites'],
    ['Standard', 'standard'],
])('builds PoE 2 league slugs without spaces (%s)', (league, expected) => {
    expect(economyLeagueSlug(league, '2')).toBe(expected)
})

it('links to the reported PoE 2 item in the correct economy', () => {
    expect(
        economyItemUrl('2', 'Conquerors of Wraeclast', {
            category: 'unique-weapons',
            detailsId: 'greentusk-sanctuary-sword',
        })
    ).toBe(
        'https://poe.ninja/poe2/economy/conquerorsofwraeclast/unique-weapons/greentusk-sanctuary-sword'
    )
})
