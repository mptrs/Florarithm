/**
 * The rules that have to be right, tested without a browser.
 *
 * Plant codes go onto physical stickers and the backup file is the only safety
 * net there is until the sync lands — both are cheaper to get wrong than to
 * discover wrong.
 */

import { kindOf } from '../src/art/kinds'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { KIND_IDS, KINDS } from '../src/art/kinds'
import { lightness, nightGreen } from '../src/art/night'
import { PAINTS } from '../src/art/paint'
import { codePrefix, generatePlantCode, isPlantCode } from '../src/lib/plantCode'
import { nextInLine, splitLineage } from '../src/lib/nameGenerator'
import { parseBackup, BackupParseError } from '../src/data/backup'
import { migrateEvent, migratePlant, migrateVocab } from '../src/data/migrate'
import { compareWishes, rankForNewWish, ranksForMove } from '../src/data/wishOrder'
import { daysBetween, formatStamp, inputValueToISO, isoToInputValue, isoWeek } from '../src/lib/date'
import { formatSpecies, normalizeCross, parseDecimal, priceInputValue, toRoman, fromRoman, speciesParts } from '../src/lib/format'
import { bindWords, cutWords, endsSentence, openingOf } from '../src/lib/sentences'
import { parseRoute } from '../src/lib/router'
import {
  ancestorsOf,
  childrenOf,
  currentPhotoEvent,
  descendantCodes,
  descendantsOf,
  lineageOf,
  nameIndex,
  potsToEmpty,
} from '../src/data/selectors'
import {
  collectionMilestones,
  comingUp,
  lastMark,
  marksUpTo,
  milestonesOf,
  recordsOf,
  timeHere,
  yearsInReview,
} from '../src/data/milestones'
import type { State } from '../src/data/store'
import type { Plant, PlantEvent, Sachets, SettleKind, VocabItem } from '../src/data/types'
import {
  doneToday,
  hardeningOf,
  intoPonOf,
  quarantineOf,
  settlingOf,
  settlingToday,
} from '../src/data/settling'
import { sachetOrderBy, sachetPhase, sachetRunOut } from '../src/data/sachets'
import { roomsToday } from '../src/data/watering'

test.describe('plant codes', () => {
  test('the prefix comes from the species, stripped and padded', () => {
    expect(codePrefix('Monstera deliciosa')).toBe('MON')
    expect(codePrefix('Anthurium')).toBe('ANT')
    // Diacritics are removed rather than dropped, so Gruyère is not GRU-Y.
    expect(codePrefix('Épipremnum')).toBe('EPI')
    // The Shortcut's bug: "A. crystallinum" must give A.C stripped to AC, not
    // the literal word its default replacement left behind.
    expect(codePrefix('A. crystallinum')).toBe('ACR')
    // Short names are padded, never truncated to something shorter than three.
    expect(codePrefix('Hoya')).toBe('HOY')
    expect(codePrefix('Zz')).toBe('ZZX')
    expect(codePrefix('')).toBe('XXX')
  })

  test('fifty plants get fifty different codes', async () => {
    const taken = new Set<string>()

    for (let i = 0; i < 50; i += 1) {
      const code = await generatePlantCode('Monstera deliciosa', 'Gruyère', taken)
      expect(taken.has(code), `${code} was handed out twice`).toBe(false)
      expect(isPlantCode(code)).toBe(true)
      taken.add(code)
    }

    expect(taken.size).toBe(50)
  })

  test('a taken code is drawn again rather than reused', async () => {
    // Half the suffix space is spoken for, so the first draw collides about
    // half the time and the retry is what makes this pass at all.
    const taken = new Set<string>()
    for (let i = 0; i < 0x8000; i += 1) {
      taken.add(`MON-${i.toString(16).toUpperCase().padStart(4, '0')}`)
    }

    for (let attempt = 0; attempt < 20; attempt += 1) {
      const code = await generatePlantCode('Monstera', '', taken)
      expect(taken.has(code)).toBe(false)
      taken.add(code)
    }
  })

  test('an exhausted prefix fails loudly instead of looping forever', async () => {
    const taken = new Set<string>()
    for (let i = 0; i < 0x10000; i += 1) {
      taken.add(`MON-${i.toString(16).toUpperCase().padStart(4, '0')}`)
    }

    await expect(generatePlantCode('Monstera', '', taken)).rejects.toThrow(/free plant code/)
  })

  test('the name is the fallback when there is no species', async () => {
    const code = await generatePlantCode('', 'Fluweel', new Set())
    expect(code.startsWith('FLU-')).toBe(true)
  })
})

test.describe('names inherit down a line', () => {
  test('a plain name is the first in its line', () => {
    expect(splitLineage('Fluweel')).toEqual({ stem: 'Fluweel', index: 1 })
    expect(splitLineage('Fluweel III')).toEqual({ stem: 'Fluweel', index: 3 })
    // A name that merely ends in those letters is not a numeral.
    expect(splitLineage('Diva')).toEqual({ stem: 'Diva', index: 1 })
  })

  test('a cutting continues the parent line', () => {
    expect(nextInLine('Fluweel', new Set(['Fluweel']))).toBe('Fluweel II')
    expect(nextInLine('Fluweel', new Set(['Fluweel', 'Fluweel II']))).toBe('Fluweel III')
    // Taken from the child rather than the parent: still the next free one.
    expect(nextInLine('Fluweel II', new Set(['Fluweel', 'Fluweel II', 'Fluweel III']))).toBe(
      'Fluweel IV',
    )
  })

  test('roman numerals round-trip', () => {
    for (const n of [1, 2, 4, 9, 14, 19, 39]) expect(fromRoman(toRoman(n))).toBe(n)
  })
})

test.describe('backups', () => {
  const valid = {
    format: 'florarithm',
    version: 2,
    exportedAt: '2026-09-05T10:00:00.000Z',
    plants: [],
    events: [],
    vocab: [],
  }

  test('a well-formed file is accepted', () => {
    expect(parseBackup(JSON.stringify(valid)).format).toBe('florarithm')
  })

  test('a file written before the sachets existed simply has none', () => {
    expect(parseBackup(JSON.stringify(valid)).sachets).toBeNull()

    const withSachets = {
      ...valid,
      sachets: { week: 34, hungOn: '2026-08-20T12:00:00.000Z', updatedAt: '2026-08-20T12:00:00.000Z' },
    }
    expect(parseBackup(JSON.stringify(withSachets)).sachets?.week).toBe(34)
  })

  test('anything else is refused, because importing replaces everything', () => {
    expect(() => parseBackup('not json')).toThrow(BackupParseError)
    expect(() => parseBackup('{"format":"something-else"}')).toThrow(BackupParseError)
    expect(() => parseBackup(JSON.stringify({ ...valid, version: 99 }))).toThrow(BackupParseError)
    expect(() => parseBackup(JSON.stringify({ ...valid, plants: undefined }))).toThrow(
      BackupParseError,
    )
  })
})

test.describe('reading version 2', () => {
  // The sync repository and every backup on disk are still version 2, so the
  // fertilizer brand has to survive being dropped rather than take the file
  // with it.
  const legacyWater = (extra: Record<string, unknown>) =>
    ({
      id: 'e1',
      plantCode: 'MON-0001',
      date: '2026-08-01T12:00:00.000Z',
      type: 'water',
      flushed: true,
      ...extra,
    }) as never

  test('a named fertilizer becomes a plain yes', () => {
    const migrated = migrateEvent(legacyWater({ fertilizerId: 'fert-1' })) as unknown as Record<
      string,
      unknown
    >
    expect(migrated.fertilized).toBe(true)
    expect(migrated.fertilizerId).toBeUndefined()
    expect(migrated.flushed).toBeUndefined()
  })

  test('a watering with no fertilizer becomes a plain no', () => {
    const migrated = migrateEvent(legacyWater({ fertilizerId: null })) as unknown as Record<
      string,
      unknown
    >
    expect(migrated.fertilized).toBe(false)
  })

  test('an event that is already version 3 is handed back untouched', () => {
    const current = {
      id: 'e2',
      plantCode: 'MON-0001',
      date: '2026-08-01T12:00:00.000Z',
      type: 'water',
      fertilized: true,
    } as never
    expect(migrateEvent(current)).toBe(current)
  })

  test('semi-hydro, the old name, comes in as passive hydro on plants and repots', () => {
    const plant = { code: 'MON-0001', name: 'Bert', genus: 'Monstera', species: '', cultivar: '', variegation: '', cross: '', system: 'semi-hydro', origin: { type: null, from: '', date: null, price: null } } as never
    expect(migratePlant(plant).system).toBe('passive-hydro')

    const repot = { id: 'e9', plantCode: 'MON-0001', date: '2026-08-01T12:00:00.000Z', type: 'repot', fromSize: 12, toSize: 14, mediumId: null, reason: '', fromSystem: 'soil', toSystem: 'semi-hydro' } as never
    expect(migrateEvent(repot)).toMatchObject({ fromSystem: 'soil', toSystem: 'passive-hydro' })

    const current = { ...(repot as object), toSystem: 'passive-hydro' } as never
    expect(migrateEvent(current)).toBe(current)
  })

  test('only the fertilizer list is dropped', () => {
    const vocab = [
      { id: '1', kind: 'location', name: 'Hallway' },
      { id: '2', kind: 'fertilizer', name: 'Plagron' },
      { id: '3', kind: 'medium', name: 'SYBAStones' },
    ] as never
    expect(migrateVocab(vocab).map((item) => item.id)).toEqual(['1', '3'])
  })

  test('a version 2 file is read rather than refused', () => {
    const file = {
      format: 'florarithm',
      version: 2,
      exportedAt: '2026-09-05T10:00:00.000Z',
      plants: [],
      events: [legacyWater({ fertilizerId: 'fert-1' })],
      vocab: [{ id: '2', kind: 'fertilizer', name: 'Plagron', createdAt: 'x' }],
    }
    const backup = parseBackup(JSON.stringify(file))
    expect(backup.version).toBe(3)
    expect(backup.vocab).toHaveLength(0)
    expect((backup.events[0] as unknown as Record<string, unknown>).fertilized).toBe(true)
  })
})

test.describe('hybrids', () => {
  // Most collector Anthuriums are a cross with no cultivar, and writing that
  // in the cultivar field would quote a variety nobody registered.
  test('a cross stands where the epithet would', () => {
    expect(
      formatSpecies({
        genus: 'Anthurium',
        species: '',
        cross: 'papillilaminum × crystallinum',
        cultivar: '',
      }),
    ).toBe('Anthurium papillilaminum × crystallinum')
  })

  test('a cultivar on a cross puts the parentage in brackets', () => {
    expect(
      formatSpecies({
        genus: 'Anthurium',
        species: '',
        cross: 'papillilaminum × crystallinum',
        cultivar: 'Dark Mama',
      }),
    ).toBe("Anthurium (papillilaminum × crystallinum) 'Dark Mama'")
  })

  test('the variegation still trails everything', () => {
    expect(
      formatSpecies({
        genus: 'Anthurium',
        species: '',
        cross: 'papillilaminum × crystallinum',
        cultivar: '',
        variegation: 'albo',
      }),
    ).toBe('Anthurium papillilaminum × crystallinum albo')
  })

  test('a plain species is written exactly as it was before the field existed', () => {
    expect(
      formatSpecies({ genus: 'Monstera', species: 'deliciosa', cultivar: 'Thai Constellation' }),
    ).toBe("Monstera deliciosa 'Thai Constellation'")
  })

  test('a lone x becomes a multiplication sign, inside a word it does not', () => {
    expect(normalizeCross('papillilaminum x crystallinum')).toBe('papillilaminum × crystallinum')
    expect(normalizeCross('luxurians x ')).toBe('luxurians × ')
    expect(normalizeCross('regale')).toBe('regale')
  })

  test('a plant stored before the field existed reads back with it empty', () => {
    const stored = {
      code: 'MON-0001',
      name: 'Bert',
      genus: 'Monstera',
      species: 'deliciosa',
      cultivar: '',
      variegation: '',
    } as unknown as Plant

    const migrated = migratePlant(stored)
    expect(migrated.cross).toBe('')
    expect(migrated.species).toBe('deliciosa')
    expect(formatSpecies(migrated)).toBe('Monstera deliciosa')
  })

  test('a plant that already has the field is handed back untouched', () => {
    const current = {
      code: 'ANT-0001',
      name: 'Vlek',
      genus: 'Anthurium',
      species: '',
      cross: 'papillilaminum × crystallinum',
      cultivar: '',
      variegation: '',
      wishNote: '',
      origin: { type: null, from: '', date: null, price: null },
      createdAt: '2026-09-01T10:00:00.000Z',
      updatedAt: '2026-09-01T10:00:00.000Z',
    } as unknown as Plant
    expect(migratePlant(current)).toBe(current)
  })

  test('"own cutting" goes where the parent says it, and stays where nothing else does', () => {
    const origin = { type: 'own-cutting', from: '', date: null, price: null } as const
    const base = { code: 'MON-0002', name: 'Bert II', genus: 'Monstera', species: '', cross: '', cultivar: '', variegation: '' }

    const withParent = { ...base, origin, parent: { code: 'MON-0001', method: 'cutting' } } as unknown as Plant
    expect(migratePlant(withParent).origin.type).toBeNull()

    const orphan = { ...base, origin, parent: null } as unknown as Plant
    expect(migratePlant(orphan).origin.type).toBe('own-cutting')
  })

  test('spaces around anything typed into a plant are gone when it is read', () => {
    const stored = {
      code: 'MON-0003',
      name: ' Gruyère ',
      genus: 'Monstera ',
      species: ' deliciosa',
      cross: '',
      cultivar: " Thai Constellation ",
      variegation: 'sectoral ',
      wishNote: '',
      origin: { type: 'shop', from: ' Wilstra ', date: null, price: null },
      parent: null,
    } as unknown as Plant

    const tidy = migratePlant(stored)
    expect(tidy.name).toBe('Gruyère')
    expect(tidy.genus).toBe('Monstera')
    expect(tidy.species).toBe('deliciosa')
    expect(tidy.cultivar).toBe('Thai Constellation')
    expect(tidy.variegation).toBe('sectoral')
    expect(tidy.origin.from).toBe('Wilstra')
    // Only the edges: a space inside a name is part of it.
    expect(formatSpecies(tidy)).toBe("Monstera deliciosa 'Thai Constellation' sectoral")
  })

  test('spaces around a note, a reason or a place are gone when they are read', () => {
    const note = { id: 'e3', plantCode: 'MON-0001', date: '2026-08-01T12:00:00.000Z', type: 'note', text: ' New leaf unfurling ' } as never
    expect((migrateEvent(note) as { text: string }).text).toBe('New leaf unfurling')

    const repot = { id: 'e4', plantCode: 'MON-0001', date: '2026-08-01T12:00:00.000Z', type: 'repot', fromSize: 12, toSize: 14, mediumId: null, reason: 'roots out ' } as never
    expect((migrateEvent(repot) as { reason: string }).reason).toBe('roots out')

    const vocab = [{ id: '1', kind: 'location', name: ' Living room ' }] as never
    expect(migrateVocab(vocab)[0]?.name).toBe('Living room')
  })
})

test.describe('dates', () => {
  test('days are counted by calendar day, not by elapsed hours', () => {
    // Watered late last night, looked at this morning: one day, not zero.
    expect(daysBetween('2026-09-04T23:30:00', '2026-09-05T07:00:00')).toBe(1)
    expect(daysBetween('2026-09-05T07:00:00', '2026-09-05T23:30:00')).toBe(0)
    expect(daysBetween('2026-08-22T12:00:00', '2026-09-05T12:00:00')).toBe(14)
  })

  test('a date input round-trips without slipping a day across a timezone', () => {
    const iso = inputValueToISO('2026-03-29')
    expect(iso).not.toBeNull()
    expect(isoToInputValue(iso as string)).toBe('2026-03-29')
  })

  test('the week number is the one printed on a sachet, Thursday deciding the year', () => {
    expect(isoWeek('2026-08-20T12:00:00')).toBe(34)
    expect(isoWeek('2026-09-18T12:00:00')).toBe(38)
    // 1 January 2026 is a Thursday, so it opens week 1 of its own year...
    expect(isoWeek('2026-01-01T12:00:00')).toBe(1)
    // ...while 1 January 2027 is a Friday, and belongs to 2026's week 53.
    expect(isoWeek('2027-01-01T12:00:00')).toBe(53)
    expect(isoWeek('2025-12-29T12:00:00')).toBe(1)
  })
})

test.describe('routing', () => {
  test('the collection\u2019s milestones live one level under Collection', () => {
    expect(parseRoute('#collection/milestones')).toEqual({ name: 'milestones' })
  })

  test('the sticker shape wins, in any case', () => {
    expect(parseRoute('#p=MON-8F3A')).toEqual({ name: 'plant', code: 'MON-8F3A' })
    expect(parseRoute('#p=mon-8f3a')).toEqual({ name: 'plant', code: 'MON-8F3A' })
  })

  test('every other route parses, and nonsense lands on Today', () => {
    expect(parseRoute('#collection/wishlist')).toEqual({ name: 'collection', filter: 'wishlist' })
    expect(parseRoute('#collection/nonsense')).toEqual({ name: 'collection', filter: 'all' })
    expect(parseRoute('#new/wish')).toEqual({ name: 'new', wish: true, parentCode: null })
    // There is no edit screen: these open a sheet over the plant's page.
    expect(parseRoute('#have/MON-8F3A')).toEqual({ name: 'edit', code: 'MON-8F3A', part: 'have' })
    expect(parseRoute('#edit/MON-8F3A')).toEqual({ name: 'edit', code: 'MON-8F3A', part: 'what' })
    expect(parseRoute('#edit/MON-8F3A/lives')).toEqual({ name: 'edit', code: 'MON-8F3A', part: 'lives' })
    expect(parseRoute('#edit/MON-8F3A/nonsense')).toEqual({ name: 'edit', code: 'MON-8F3A', part: 'what' })
    expect(parseRoute('')).toEqual({ name: 'today', room: null })
    expect(parseRoute('#settings')).toEqual({ name: 'settings', part: null })
    expect(parseRoute('#settings/places')).toEqual({ name: 'settings', part: 'places' })
    expect(parseRoute('#settings/nonsense')).toEqual({ name: 'settings', part: null })
    expect(parseRoute('#whatever')).toEqual({ name: 'today', room: null })
  })
})

test.describe("the plant's picture", () => {
  const plant = (extra: Partial<Plant> = {}): Plant => ({
    code: 'MON-0001',
    name: 'Gruyère',
    genus: 'Monstera',
    species: '',
    cross: '',
    cultivar: '',
    variegation: '',
    locationId: null,
    system: 'soil',
    potSize: null,
    mediumId: null,
    origin: { type: null, from: '', date: null, price: null },
    parent: null,
    status: 'active',
    wish: false,
    wishNote: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })

  const shot = (id: string, date: string, extra: Partial<PlantEvent> = {}): PlantEvent =>
    ({
      id,
      plantCode: 'MON-0001',
      type: 'photo',
      date,
      photo: { width: 4, height: 4 },
      ...extra,
    }) as PlantEvent

  const stateOf = (one: Plant, events: PlantEvent[]): State => ({
    status: 'ready',
    plants: [one],
    events,
    vocab: [],
    sachets: null,
    sachetsDownAt: null,
    lastBackupAt: null,
  })

  const june = shot('june', '2026-06-01T00:00:00.000Z')
  const august = shot('august', '2026-08-01T00:00:00.000Z')

  test('is the newest photograph when nothing has been chosen', () => {
    const state = stateOf(plant(), [june, august])
    expect(currentPhotoEvent(state, 'MON-0001')?.id).toBe('august')
  })

  test('is the chosen one when there is a choice', () => {
    const state = stateOf(plant({ photoEventId: 'june' }), [june, august])
    expect(currentPhotoEvent(state, 'MON-0001')?.id).toBe('june')
  })

  test('falls back to the newest when the chosen entry is deleted', () => {
    // The choice is left pointing at nothing rather than rewritten on delete:
    // the fallback is what makes that safe, from either device's copy.
    const state = stateOf(plant({ photoEventId: 'june' }), [
      { ...june, deleted: true } as PlantEvent,
      august,
    ])
    expect(currentPhotoEvent(state, 'MON-0001')?.id).toBe('august')
  })

  test('is nothing at all when no entry carries a photograph', () => {
    const state = stateOf(plant({ photoEventId: 'gone' }), [])
    expect(currentPhotoEvent(state, 'MON-0001')).toBeNull()
  })
})

test.describe('the family', () => {
  /**
   * Ophelia — Marla — { Juno, Nova, Wilma }, and under Nova, Pim and Terra.
   * Four generations, a fork in the middle, and everything named once.
   */
  const kin = (code: string, parent: string | null, extra: Partial<Plant> = {}): Plant =>
    ({
      code,
      name: code,
      genus: 'Monstera',
      species: '',
      cultivar: '',
      variegation: '',
      locationId: null,
      system: 'soil',
      potSize: null,
      mediumId: null,
      origin: { type: null, from: '', date: null, price: null },
      parent: parent ? { code: parent, method: 'cutting' } : null,
      status: 'active',
      wish: false,
      wishNote: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      ...extra,
    }) as Plant

  const stateOf = (plants: Plant[]): State => ({
    status: 'ready',
    plants,
    events: [],
    vocab: [],
    sachets: null,
    sachetsDownAt: null,
    lastBackupAt: null,
  })

  const family = stateOf([
    kin('OPH', null),
    kin('MAR', 'OPH'),
    kin('JUN', 'MAR', { createdAt: '2026-02-01T00:00:00.000Z' }),
    kin('NOV', 'MAR', { createdAt: '2026-03-01T00:00:00.000Z' }),
    kin('WIL', 'MAR', { createdAt: '2026-04-01T00:00:00.000Z' }),
    kin('PIM', 'NOV'),
    kin('TER', 'NOV'),
  ])

  test('the line above a plant reads oldest first', () => {
    expect(ancestorsOf(family, 'PIM').map((plant) => plant.code)).toEqual(['OPH', 'MAR', 'NOV'])
    expect(ancestorsOf(family, 'OPH')).toEqual([])
  })

  test('the line stops at a tombstone rather than walking through it', () => {
    const buried = stateOf([
      kin('OPH', null),
      kin('MAR', 'OPH', { deleted: true }),
      kin('NOV', 'MAR'),
    ])
    expect(ancestorsOf(buried, 'NOV')).toEqual([])
  })

  test('a plant that died is still where the cutting came from', () => {
    const gone = stateOf([kin('OPH', null, { status: 'died' }), kin('MAR', 'OPH')])
    expect(ancestorsOf(gone, 'MAR').map((plant) => plant.code)).toEqual(['OPH'])
  })

  test('the tree below a plant keeps its shape', () => {
    const below = descendantsOf(family, 'MAR')
    expect(below.map((node) => node.plant.code)).toEqual(['JUN', 'NOV', 'WIL'])
    expect(below[1]?.children.map((node) => node.plant.code)).toEqual(['PIM', 'TER'])
    expect(descendantsOf(family, 'PIM')).toEqual([])
  })

  test('cuttings read in the order they were taken', () => {
    expect(childrenOf(family, 'MAR').map((plant) => plant.code)).toEqual(['JUN', 'NOV', 'WIL'])
  })

  test('everything below a plant, flat, is what it may not descend from', () => {
    expect([...descendantCodes(family, 'MAR')].sort()).toEqual(['JUN', 'NOV', 'PIM', 'TER', 'WIL'])
    expect(descendantCodes(family, 'PIM').size).toBe(0)
  })

  test('the counts are the whole line, not the distance from the top', () => {
    for (const code of ['OPH', 'NOV', 'PIM']) {
      expect(lineageOf(family, code).generations).toBe(4)
    }
    expect(lineageOf(family, 'NOV').plants).toBe(5)
  })

  /**
   * Nothing in the record stops two plants naming each other, and nothing on
   * the page survives a walk that never ends. Both directions have to stop.
   */
  test('a loop stops rather than hanging the page', () => {
    const loop = stateOf([kin('AAA', 'BBB'), kin('BBB', 'AAA')])

    expect(ancestorsOf(loop, 'AAA').map((plant) => plant.code)).toEqual(['BBB'])
    expect(descendantsOf(loop, 'AAA').map((node) => node.plant.code)).toEqual(['BBB'])
    expect(descendantsOf(loop, 'AAA')[0]?.children).toEqual([])
    expect(descendantCodes(loop, 'AAA').has('BBB')).toBe(true)

    // Drawn, it is one plant in one place: whatever is already above you is
    // not also listed below you, so the rail never names the same plant twice.
    const drawn = lineageOf(loop, 'AAA')
    expect(drawn.descendants).toEqual([])
    expect(drawn.plants).toBe(2)
    expect(drawn.generations).toBe(2)
  })

  test('a plant that names itself is not its own parent', () => {
    const self = stateOf([kin('AAA', 'AAA')])

    expect(ancestorsOf(self, 'AAA')).toEqual([])
    expect(descendantsOf(self, 'AAA')).toEqual([])
    expect(descendantCodes(self, 'AAA').size).toBe(0)
  })
})

test.describe('milestones', () => {
  /**
   * Every line is read out of the log, so the only thing worth testing is the
   * reading: the order, the one figure each line is allowed to carry, and the
   * anniversary, which is the single value that changes without anything being
   * logged at all.
   */
  const ago = (years: number, months = 0): string => {
    const date = new Date()
    date.setFullYear(date.getFullYear() - years)
    date.setMonth(date.getMonth() - months)
    return date.toISOString()
  }

  const grown = (extra: Partial<Plant> = {}): Plant =>
    ({
      code: 'ANT-0001',
      name: 'Fluweel',
      genus: 'Anthurium',
      species: '',
      cross: '',
      cultivar: '',
      variegation: '',
      locationId: null,
      system: 'passive-hydro',
      potSize: 19,
      mediumId: null,
      origin: { type: 'nursery', from: '', date: ago(5, 1), price: null },
      parent: null,
      status: 'active',
      wish: false,
      wishNote: '',
      createdAt: ago(5, 1),
      updatedAt: ago(5, 1),
      ...extra,
    }) as Plant

  const log = (id: string, extra: Partial<PlantEvent>): PlantEvent =>
    ({ id, plantCode: 'ANT-0001', date: ago(4), ...extra }) as PlantEvent

  const stateOf = (one: Plant, events: PlantEvent[]): State => ({
    status: 'ready',
    plants: [one],
    events,
    vocab: [],
    lastBackupAt: null,
    sachets: null,
    sachetsDownAt: null,
  })

  test('the chronicle runs oldest first and carries the wait it was told', () => {
    const state = stateOf(grown(), [
      log('note', { type: 'note', date: ago(5, 1), text: 'Finally.', fromWishlist: 214 }),
      log('leaf', { type: 'leaf', date: ago(5) }),
    ])

    const dated = milestonesOf(state, 'ANT-0001')
    expect(dated.map((item) => item.title)).toEqual([
      'Arrived',
      'First new leaf',
      'Five years here',
    ])
    expect(dated[0]?.detail).toBe('after 214 days on the wishlist, the first plant')
    expect(dated[1]?.detail).toBe('the first in the collection')
    expect(dated.map((item) => item.ribbon)).toEqual(['plants', 'grown', 'plants'])
  })

  test('the anniversary is the last one that passed, never the next one', () => {
    // Three years and eleven months in: the fourth year has not come round,
    // so the card must not round up to it.
    const justUnder = stateOf(grown({ origin: { type: null, from: '', date: ago(4, -1), price: null } }), [
      log('leaf', { type: 'leaf', date: ago(3) }),
    ])

    expect(milestonesOf(justUnder, 'ANT-0001').map((item) => item.title)).toEqual([
      'Arrived',
      'First new leaf',
      'Three years here',
    ])
  })

  test('a plant in its first year has no anniversary at all', () => {
    const fresh = stateOf(grown({ origin: { type: null, from: '', date: ago(0, 4), price: null } }), [])

    // Nothing but the day it came, so the day it will be a year here stands
    // under it, and is not passed off as something that happened.
    const dated = milestonesOf(fresh, 'ANT-0001')
    expect(dated.map((item) => item.title)).toEqual(['Arrived', 'One year here'])
    expect(dated[1]?.ahead).toBe(true)
    expect(dated[1]?.ribbon).toBeUndefined()
  })

  test('a first bloom says how long it took, a plant with no arrival says nothing', () => {
    const known = stateOf(grown(), [log('bloom', { type: 'bloom', date: ago(4, 1) })])
    expect(milestonesOf(known, 'ANT-0001')[1]?.detail).toBe('365 days after it arrived, the first in the collection')

    const unknown = stateOf(grown({ origin: { type: null, from: '', date: null, price: null } }), [
      log('bloom', { type: 'bloom', date: ago(4, 1) }),
    ])
    const dated = milestonesOf(unknown, 'ANT-0001')
    expect(dated.map((item) => item.title)).toEqual(['The first plant', 'First bloom'])
    expect(dated[1]?.detail).toBe('the first in the collection')
  })

  test('the earliest of a kind is the one named, not the latest', () => {
    const first = ago(3)
    const state = stateOf(grown(), [
      log('late', { type: 'bloom', date: ago(1) }),
      log('early', { type: 'bloom', date: first }),
    ])

    const bloom = milestonesOf(state, 'ANT-0001').find((item) => item.title === 'First bloom')
    expect(bloom?.date).toBe(first)
  })

  test('a pot is a milestone from the second repot, with the sizes it climbed', () => {
    const once = stateOf(grown(), [
      log('a', { type: 'repot', date: ago(3), fromSize: 12, toSize: 15, mediumId: null, reason: '' }),
    ])
    // One repot is what Care's Last repot row already says.
    expect(milestonesOf(once, 'ANT-0001').some((item) => item.title.endsWith('pot'))).toBe(false)

    const last = ago(1)
    const twice = stateOf(grown(), [
      log('a', { type: 'repot', date: ago(3), fromSize: 12, toSize: 15, mediumId: null, reason: '' }),
      log('b', { type: 'repot', date: last, fromSize: 15, toSize: 19, mediumId: null, reason: '' }),
    ])
    const pot = milestonesOf(twice, 'ANT-0001').find((item) => item.title === 'Into its third pot')
    expect(pot?.date).toBe(last)
    expect(pot?.detail).toBe('12 → 15 → 19 cm')
  })

  test('a watering counts on the day it crossed the last round number', () => {
    const waterings = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        log(`w${index}`, {
          type: 'water',
          date: new Date(Date.UTC(2022, 0, 1 + index * 7)).toISOString(),
          fertilized: true,
        }),
      )
    const titles = (count: number) =>
      milestonesOf(stateOf(grown(), waterings(count)), 'ANT-0001').map((item) => item.title)

    expect(titles(49)).not.toContain('Watered for the 50th time')
    expect(titles(50)).toContain('Watered for the 50th time')

    // 214 waterings: the 200th, dated the day it happened — and only that one.
    const at214 = milestonesOf(stateOf(grown(), waterings(214)), 'ANT-0001')
    const watered = at214.filter((item) => item.title.startsWith('Watered'))
    expect(watered.map((item) => item.title)).toEqual(['Watered for the 200th time'])
    expect(watered[0]?.date).toBe(new Date(Date.UTC(2022, 0, 1 + 199 * 7)).toISOString())
  })

  test('a leaf counts on the day it crossed the last round number', () => {
    const leaves = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        log(`l${index}`, { type: 'leaf', date: new Date(Date.UTC(2022, 0, 1 + index * 20)).toISOString() }),
      )
    const titles = (count: number) =>
      milestonesOf(stateOf(grown(), leaves(count)), 'ANT-0001').map((item) => item.title)

    expect(titles(9).filter((title) => title.endsWith('new leaf'))).toEqual(['First new leaf'])
    expect(titles(10)).toContain('The 10th new leaf')
    expect(titles(49)).toContain('The 25th new leaf')

    const at120 = milestonesOf(stateOf(grown(), leaves(120)), 'ANT-0001')
    const mark = at120.find((item) => item.title === 'The 100th new leaf')
    expect(mark?.date).toBe(new Date(Date.UTC(2022, 0, 1 + 99 * 20)).toISOString())
  })

  test('a tombstoned entry is not a milestone', () => {
    const state = stateOf(grown(), [
      log('gone', { type: 'bloom', date: ago(4), deleted: true }),
      log('leaf', { type: 'leaf', date: ago(3) }),
    ])

    expect(milestonesOf(state, 'ANT-0001').map((item) => item.title)).toEqual([
      'Arrived',
      'First new leaf',
      'Five years here',
    ])
  })
})

test.describe('the collection\u2019s milestones', () => {
  const at = (day: number) => new Date(Date.UTC(2022, 0, 1 + day)).toISOString()

  const plant = (code: string, day: number, extra: Partial<Plant> = {}): Plant =>
    ({
      code,
      name: code,
      genus: 'Anthurium',
      species: '',
      cross: '',
      cultivar: '',
      variegation: '',
      locationId: null,
      system: 'soil',
      potSize: null,
      mediumId: null,
      origin: { type: 'shop', from: '', date: at(day), price: null },
      parent: null,
      status: 'active',
      wish: false,
      wishNote: '',
      createdAt: at(day),
      updatedAt: at(day),
      ...extra,
    }) as Plant

  const stateOf = (plants: Plant[], events: PlantEvent[] = []): State => ({
    status: 'ready',
    plants,
    events,
    vocab: [],
    lastBackupAt: null,
    sachets: null,
    sachetsDownAt: null,
  })

  const titles = (state: State) => collectionMilestones(state).map((item) => item.title)

  test('a round number is the last mark passed, then every step past the marks', () => {
    expect(lastMark(9, [10, 25, 50], 50)).toBeNull()
    expect(lastMark(24, [10, 25, 50], 50)).toBe(10)
    expect(lastMark(149, [10, 25, 50], 50)).toBe(100)
    expect(lastMark(214, [50, 100], 100)).toBe(200)
  })

  test('the tenth plant is dated the day it arrived, and a dead one still counts', () => {
    const plants = Array.from({ length: 10 }, (_, index) =>
      plant(`P${index}`, index * 10, index === 3 ? { status: 'died' } : {}),
    )
    const tenth = collectionMilestones(stateOf(plants)).find((item) => item.title === 'The 10th plant')
    expect(tenth?.date).toBe(at(90))
    expect(tenth?.code).toBe('P9')
    expect(tenth?.figure).toBe('10')
  })

  test('a wish and a deleted record are not plants that came in', () => {
    const plants = [
      ...Array.from({ length: 9 }, (_, index) => plant(`P${index}`, index)),
      plant('W', 20, { wish: true }),
      plant('D', 21, { deleted: true }),
    ]
    expect(titles(stateOf(plants))).not.toContain('The 10th plant')
  })

  test('grown here, generations and the largest family read the parent edge', () => {
    const plants = [
      plant('ROOT', 0),
      plant('A', 10, { parent: { code: 'ROOT', method: 'cutting' } }),
      plant('B', 20, { parent: { code: 'A', method: 'cutting' } }),
      plant('C', 30, { parent: { code: 'B', method: 'cutting' } }),
      plant('D', 40, { parent: { code: 'ROOT', method: 'cutting' } }),
    ]
    const all = collectionMilestones(stateOf(plants))
    expect(all.find((item) => item.title === 'A fourth generation')?.detail).toBe('from a line started in 2022')
    // The family is its root's rosette, on the day the fifth of it came.
    expect(all.find((item) => item.title === 'A family of 5')).toMatchObject({ code: 'ROOT', date: at(40) })
    expect(all.find((item) => item.title === 'The 5th grown here')).toBeUndefined()
    expect(all.find((item) => item.title === 'First plant grown here')).toMatchObject({
      code: 'A',
      detail: 'a cutting of ROOT',
    })
  })

  test('no milestone makes way for a later one', () => {
    const plants = Array.from({ length: 26 }, (_, index) => plant(`P${index}`, index))
    expect(titles(stateOf(plants)).filter((title) => title.endsWith('plant'))).toEqual([
      'The 25th plant',
      'The 10th plant',
      'The first plant',
    ])
    expect(marksUpTo(149, [10, 25, 50], 50)).toEqual([10, 25, 50, 100])
    expect(marksUpTo(9, [10], 10)).toEqual([])
  })

  test('a bloom written down twice in a week is one bloom', () => {
    const bloom = (id: string, day: number) => ({ id, plantCode: 'A', type: 'bloom', date: at(day) }) as PlantEvent
    expect(titles(stateOf([plant('A', 0)], [bloom('1', 10), bloom('2', 14)]))).not.toContain('Bloomed again')
    expect(titles(stateOf([plant('A', 0)], [bloom('1', 10), bloom('2', 40)]))).toContain('Bloomed again')
  })

  test('the years are counted for plants still here, and only whole ones', () => {
    const ago = (years: number, days: number) => {
      const date = new Date()
      date.setFullYear(date.getFullYear() - years)
      date.setDate(date.getDate() + days)
      return { type: null, from: '', date: date.toISOString(), price: null }
    }
    const nearly = plant('NEARLY', 0, { origin: ago(1, 1) })
    const passed = plant('PASSED', 0, { origin: ago(2, -1) })
    const died = plant('DIED', 0, { origin: ago(5, -1), status: 'died' })
    expect(timeHere(nearly)?.years).toBe(0)
    expect(timeHere(passed)?.years).toBe(2)
    // By the day and not the hour: dates are kept at noon, and this is read in
    // the morning as well.
    const tonight = new Date()
    tonight.setHours(23, 59)
    const at = (date: Date) => timeHere(plant('T', 0, { origin: { ...ago(0, 0), date: date.toISOString() } }))
    expect(at(tonight)?.years).toBe(0)
    tonight.setFullYear(tonight.getFullYear() - 1)
    expect(at(tonight)?.years).toBe(1)
    // Nothing says when it died, so its years would be a guess.
    expect(timeHere(died)).toBeNull()

    const state = stateOf([nearly, passed, died])
    const years = collectionMilestones(state).filter((win) => win.of === 'year')
    expect(years.map((win) => [win.code, win.figure])).toEqual([
      ['PASSED', '2 yr'],
      ['PASSED', '1 yr'],
    ])
    expect(comingUp(state).map((day) => [day.plants[0]?.code, day.title])).toEqual([
      ['NEARLY', 'one year here'],
      ['PASSED', 'three years here'],
    ])
    expect(milestonesOf(state, 'DIED').map((line) => line.title)).toEqual(['Arrived'])
  })

  test('on the day it arrived, a leaf comes after arriving whatever the hour', () => {
    const noon = '2026-05-04T12:00:00'
    const arrived = plant('A', 0, {
      createdAt: new Date(noon).toISOString(),
      origin: { type: null, from: '', date: new Date(noon).toISOString(), price: null },
    })
    const leaf = { id: 'l', plantCode: 'A', type: 'leaf', date: new Date('2026-05-04T09:00:00').toISOString() } as PlantEvent
    const state = stateOf([arrived], [leaf])
    expect(milestonesOf(state, 'A').slice(0, 2).map((line) => line.title)).toEqual(['Arrived', 'First new leaf'])
    expect(collectionMilestones(state).filter((win) => win.of !== 'year')[0]?.title).toBe('First new leaf')
  })

  test('a record names who holds it', () => {
    const plants = [
      plant('H1', 0, { genus: 'Hoya' }),
      plant('A1', 2),
      plant('A2', 3, { parent: { code: 'A1', method: 'cutting' } }),
      plant('A3', 4, { parent: { code: 'A1', method: 'cutting' } }),
    ]
    const leaves = ['H1', 'A1', 'A1', 'A1'].map(
      (plantCode, index) => ({ id: `l${index}`, plantCode, type: 'leaf', date: at(10 + index) }) as PlantEvent,
    )
    const state = stateOf(plants, leaves)
    const value = (name: string) => recordsOf(state).find((record) => record.name === name)
    expect(value('Largest genus')).toMatchObject({ genus: 'Anthurium', value: ', 3 plants' })
    expect(value('Largest family')).toMatchObject({ code: 'A1', value: 'A1, 3 plants' })
    expect(value('Most new leaves')).toMatchObject({ code: 'A1', value: 'A1, 3' })
    expect(milestonesOf(state, 'A1').map((line) => line.title)).toEqual([
      'Arrived',
      'First cutting taken',
      'The largest family',
      'First new leaf',
      'Most new leaves',
      expect.stringMatching(/years here$/),
    ])
  })

  test('the longest wait is the one named, and each year counts what it added', () => {
    const plants = [plant('A', 0), plant('B', 400, { origin: { type: 'own-cutting', from: '', date: at(400), price: null } })]
    const events = [
      { id: 'n1', plantCode: 'A', type: 'note', date: at(0), text: '', fromWishlist: 30 },
      { id: 'n2', plantCode: 'B', type: 'note', date: at(400), text: '', fromWishlist: 412 },
      { id: 'l1', plantCode: 'A', type: 'leaf', date: at(5) },
      { id: 'b1', plantCode: 'B', type: 'bloom', date: at(420) },
    ] as PlantEvent[]
    const state = stateOf(plants, events)
    expect(recordsOf(state).find((record) => record.name === 'Longest on the wishlist')?.value).toBe('B, 412 days')
    expect(yearsInReview(state)).toEqual([
      { year: 2023, leaves: 0, blooms: 1, added: 1, grown: 1 },
      { year: 2022, leaves: 1, blooms: 0, added: 1, grown: 0 },
    ])
  })
})

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(dir, entry.name))
      : entry.name.endsWith('.tsx')
        ? [join(dir, entry.name)]
        : [],
  )

test.describe('spacing', () => {
  /**
   * The scale in `styles.css`, enforced. Tailwind will happily build `px-3.5`
   * or `mt-[13px]`, so the only way the eight steps stay the only eight is a
   * test that reads every class the app writes and refuses the rest — the
   * same reason the stock palette is cleared rather than merely avoided.
   */
  const STEPS = new Set(['0', 'px', '1', '2', '3', '4', '6', '8', '12', '16'])
  // Longest first, so `inset-x-0` is read as inset-x at 0 and not as inset at
  // something called `x-0`.
  const PROPS =
    '(?:space-x|space-y|inset-x|inset-y|gap-x|gap-y|inset|bottom|right|left|top|gap|px|py|pt|pb|pl|pr|mx|my|mt|mb|ml|mr|p|m)'
  // Numbers and arbitrary values only: a word after the dash is either a named
  // token or not a class at all (`right-aligned` in a comment).
  const CLASS = new RegExp(`(?<![\\w-])-?${PROPS}-(\\d+(?:\\.\\d+)?|px|\\[[^\\]]+\\])(?![\\w.\\[-])`, 'g')

  /** An arbitrary value is allowed when every length in it comes from the
   *  scale: `--spacing(n)` on a step, the safe area, a token, or a hairline. */
  const derived = (value: string): boolean => {
    const steps = [...value.matchAll(/--spacing\(([\d.]+)\)/g)].map((match) => match[1] ?? '')
    if (steps.some((step) => !STEPS.has(step))) return false
    const rest = value
      .replace(/--spacing\([\d.]+\)/g, '')
      .replace(/env\([^)]*\)/g, '')
      .replace(/var\(--[\w-]+\)/g, '')
    return [...rest.matchAll(/(\d*\.?\d+)(px|rem|em)/g)].every(
      ([, number, unit]) => unit === 'px' && Number(number) <= 1,
    )
  }

  test('every gap, padding, margin and offset is a step of the scale', () => {
    const strays: string[] = []

    for (const file of sources('src')) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          for (const match of line.matchAll(CLASS)) {
            const value = match[1] ?? ''
            const ok = value.startsWith('[') ? derived(value.slice(1, -1)) : STEPS.has(value)
            if (!ok) strays.push(`${file}:${index + 1}  ${match[0]}`)
          }
        })
    }

    expect(strays, 'off the spacing scale — see Spacing in DESIGN.md').toEqual([])
  })
})

test.describe('sachets', () => {
  const hung = (date: string): Sachets => ({
    week: 34,
    hungOn: new Date(`${date}T12:00:00`).toISOString(),
    updatedAt: new Date(`${date}T12:00:00`).toISOString(),
  })
  const day = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const at = (date: string) => new Date(`${date}T09:00:00`)

  test('they run out four weeks after going up', () => {
    // Hung Thursday 20 August, out Thursday 17 September.
    expect(day(sachetRunOut(hung('2026-08-20')))).toBe('2026-09-17')
  })

  test('the order day is five working days back, stepping over the weekend', () => {
    // Out on Thursday 17 September: order by Thursday 10th.
    expect(day(sachetOrderBy(hung('2026-08-20')))).toBe('2026-09-10')
    // Out on Monday 21st: the weekend does not count, so order by Monday 14th
    // — five calendar days back would be Wednesday, with a weekend of no
    // shipping and no Sunday post still inside the margin.
    expect(day(sachetOrderBy(hung('2026-08-24')))).toBe('2026-09-14')
  })

  test('the line moves from hanging to order to spent on those days', () => {
    const sachets = hung('2026-08-20')
    expect(sachetPhase(sachets, at('2026-09-09'))).toBe('hanging')
    expect(sachetPhase(sachets, at('2026-09-10'))).toBe('order')
    expect(sachetPhase(sachets, at('2026-09-16'))).toBe('order')
    expect(sachetPhase(sachets, at('2026-09-17'))).toBe('spent')
    expect(sachetPhase(sachets, at('2026-09-20'))).toBe('spent')
  })
})

test.describe('cachepots to empty', () => {
  const plant = (code: string, extra: Partial<Plant> = {}): Plant => ({
    code,
    name: code,
    genus: 'Monstera',
    species: '',
    cross: '',
    cultivar: '',
    variegation: '',
    locationId: null,
    system: 'soil',
    potSize: null,
    mediumId: null,
    origin: { type: null, from: '', date: null, price: null },
    parent: null,
    status: 'active',
    wish: false,
    wishNote: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })

  /** Noon, `back` days ago — far enough from midnight that no timezone moves it a day. */
  const daysAgo = (back: number): string => {
    const date = new Date()
    date.setDate(date.getDate() - back)
    date.setHours(12, 0, 0, 0)
    return date.toISOString()
  }

  let next = 0
  const event = (plantCode: string, type: 'water' | 'drain', date: string, extra = {}): PlantEvent =>
    ({ id: `e${(next += 1)}`, plantCode, type, date, fertilized: true, ...extra }) as PlantEvent

  const stateOf = (plants: Plant[], events: PlantEvent[]): State => ({
    status: 'ready',
    plants,
    events,
    vocab: [],
    sachets: null,
    sachetsDownAt: null,
    lastBackupAt: null,
  })

  const codes = (state: State) => potsToEmpty(state).map((pot) => pot.plant.code)

  test('a plant on soil joins the day after its watering, not the day of it', () => {
    const plants = [plant('YESTERDAY'), plant('TODAY')]
    const state = stateOf(plants, [
      event('YESTERDAY', 'water', daysAgo(1)),
      event('TODAY', 'water', daysAgo(0)),
    ])
    expect(codes(state)).toEqual(['YESTERDAY'])
  })

  test('only soil, only plants still cared for', () => {
    const plants = [
      plant('SOIL'),
      plant('HYDRO', { system: 'hydro' }),
      plant('SEMI', { system: 'passive-hydro' }),
      plant('DORMANT', { status: 'dormant' }),
      plant('WISH', { wish: true }),
    ]
    const state = stateOf(
      plants,
      plants.map((one) => event(one.code, 'water', daysAgo(1))),
    )
    expect(codes(state)).toEqual(['SOIL'])
  })

  test('an emptying after the watering takes it off — from tomorrow; today it stays, ticked', () => {
    const emptiedToday = event('A', 'drain', daysAgo(0))
    const today = stateOf([plant('A')], [event('A', 'water', daysAgo(2)), emptiedToday])
    expect(potsToEmpty(today)[0]?.emptied?.id).toBe(emptiedToday.id)

    const earlier = stateOf([plant('A')], [event('A', 'water', daysAgo(3)), event('A', 'drain', daysAgo(2))])
    expect(codes(earlier)).toEqual([])
  })

  test('a new watering starts it over, and an emptying before it does not count', () => {
    const state = stateOf(
      [plant('A')],
      [event('A', 'water', daysAgo(5)), event('A', 'drain', daysAgo(4)), event('A', 'water', daysAgo(1))],
    )
    expect(potsToEmpty(state)).toMatchObject([{ emptied: null }])
  })

  test('an emptying taken back puts the pot back on the list', () => {
    const state = stateOf(
      [plant('A')],
      [event('A', 'water', daysAgo(1)), event('A', 'drain', daysAgo(0), { deleted: true })],
    )
    expect(potsToEmpty(state)).toMatchObject([{ emptied: null }])
  })

  test('the longest forgotten is at the top', () => {
    const state = stateOf(
      [plant('NEW'), plant('OLD')],
      [event('NEW', 'water', daysAgo(1)), event('OLD', 'water', daysAgo(4))],
    )
    expect(codes(state)).toEqual(['OLD', 'NEW'])
  })

  test('an emptying later on the day of a back-dated watering does not count for it', () => {
    // Emptied yesterday afternoon; the watering that evening was logged this
    // morning as "Yesterday", which carries midday — hours before the emptying.
    const afternoon = new Date(daysAgo(1))
    afternoon.setHours(16)
    const state = stateOf(
      [plant('A')],
      [event('A', 'water', daysAgo(3)), event('A', 'drain', afternoon.toISOString()), event('A', 'water', daysAgo(1))],
    )
    expect(potsToEmpty(state)).toMatchObject([{ emptied: null }])
  })

  test('watering a plant that was not due leaves it where it stood', () => {
    // MOIST is past its rhythm but was felt still wet yesterday; EARLY is
    // simply not at its day yet.
    const plants = [plant('DUE'), plant('MOIST'), plant('EARLY')]
    const before = [
      ...['DUE', 'MOIST'].flatMap((code) => [9, 16, 23].map((day) => event(code, 'water', daysAgo(day)))),
      ...[2, 9, 16].map((day) => event('EARLY', 'water', daysAgo(day))),
      { id: 'felt', plantCode: 'MOIST', type: 'wet', date: daysAgo(1) } as PlantEvent,
    ]
    const shelves = (events: PlantEvent[]) =>
      roomsToday(stateOf(plants, events), 7).map((room) => ({
        due: room.due.map((each) => each.plant.code),
        rest: room.rest.map((each) => each.plant.code),
      }))

    const morning = shelves(before)
    expect(morning).toEqual([{ due: ['DUE'], rest: ['MOIST', 'EARLY'] }])

    const watered = plants.map((one) => event(one.code, 'water', daysAgo(0)))
    expect(shelves([...watered, ...before])).toEqual(morning)
  })
})

test.describe('typed numbers', () => {
  test('a decimal comma reads the same as a decimal point', () => {
    expect(parseDecimal('12,50')).toBe(12.5)
    expect(parseDecimal('12.50')).toBe(12.5)
    expect(parseDecimal(' 7 ')).toBe(7)
    expect(parseDecimal(',5')).toBe(0.5)
  })

  test('with both marks, the last one is the decimal point', () => {
    expect(parseDecimal('1.234,50')).toBe(1234.5)
    expect(parseDecimal('1,234.50')).toBe(1234.5)
  })

  test('a stored price goes back into the field with a comma and both cents', () => {
    expect(priceInputValue(12.5)).toBe('12,50')
    expect(priceInputValue(8)).toBe('8,00')
    expect(priceInputValue(null)).toBe('')
    expect(parseDecimal(priceInputValue(12.5)!)).toBe(12.5)
  })

  test('empty or unreadable is no value at all', () => {
    expect(parseDecimal('')).toBeNull()
    expect(parseDecimal('   ')).toBeNull()
    expect(parseDecimal('twaalf')).toBeNull()
    expect(parseDecimal('12,5a')).toBeNull()
  })
})

test.describe('names', () => {
  const plant = (code: string, genus: string, species = '', extra: Partial<Plant> = {}): Plant => ({
    code,
    name: code,
    genus,
    species,
    cross: '',
    cultivar: '',
    variegation: '',
    locationId: null,
    system: 'soil',
    potSize: null,
    mediumId: null,
    origin: { type: null, from: '', date: null, price: null },
    parent: null,
    status: 'active',
    wish: false,
    wishNote: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })

  test('a typo is a genus of its own, sorted next to the one it meant', () => {
    const index = nameIndex([
      plant('A', 'Anthurium', 'crystallinum'),
      plant('B', 'Anthurium', 'crystallinum'),
      plant('C', 'Anthurium', '', { cross: 'papillilaminum × crystallinum' }),
      plant('D', 'Anthurim', 'crystalinum'),
      plant('E', 'anthurium'),
      plant('F', 'Monstera', 'deliciosa', { wish: true }),
      plant('G', 'Monstera', 'deliciosa', { deleted: true }),
      plant('H', ' '),
    ])

    expect(index.map((genus) => [genus.name, genus.plants.length])).toEqual([
      ['Anthurim', 1],
      ['anthurium', 1],
      ['Anthurium', 3],
      ['Monstera', 1],
    ])
    const anthurium = index[2]!
    expect(anthurium.species.map((species) => [species.name, species.plants.length])).toEqual([
      ['crystallinum', 2],
    ])
    expect(anthurium.unnamed).toBe(1)
  })
})

test.describe('settling in', () => {
  const plant = (code: string, extra: Partial<Plant> = {}): Plant => ({
    code,
    name: code,
    genus: 'Anthurium',
    species: '',
    cross: '',
    cultivar: '',
    variegation: '',
    locationId: null,
    system: 'soil',
    potSize: null,
    mediumId: null,
    origin: { type: null, from: '', date: null, price: null },
    parent: null,
    status: 'active',
    wish: false,
    wishNote: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })

  const daysAgo = (back: number): string => {
    const date = new Date()
    date.setDate(date.getDate() - back)
    date.setHours(12, 0, 0, 0)
    return date.toISOString()
  }

  let next = 0
  const id = () => `s${(next += 1)}`
  const settle = (
    plantCode: string,
    kind: SettleKind,
    step: 'start' | 'longer' | 'skip',
    date: string,
  ): PlantEvent => ({ id: id(), type: 'settle', plantCode, kind, step, date })
  const water = (plantCode: string, date: string, extra = {}): PlantEvent =>
    ({ id: id(), type: 'water', plantCode, date, fertilized: true, ...extra }) as PlantEvent
  const aired = (plantCode: string, date: string): PlantEvent => ({ id: id(), type: 'aired', plantCode, date })

  const attic: VocabItem = {
    id: 'attic',
    kind: 'location',
    name: 'Attic',
    archived: false,
    quarantineWeeks: 4,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }

  const stateOf = (plants: Plant[], events: PlantEvent[], vocab: VocabItem[] = []): State => ({
    status: 'ready',
    plants,
    events,
    vocab,
    sachets: null,
    sachetsDownAt: null,
    lastBackupAt: null,
  })

  const today = (state: State) => settlingToday(state).map((item) => `${item.plant.code}:${item.kind}`)

  test('the tissue-culture tick starts nothing; Today asks six weeks after it arrived', () => {
    const fresh = plant('NEW', { tissueCulture: true, origin: { type: null, from: '', date: daysAgo(10), price: null } })
    const old = plant('OLD', { tissueCulture: true, origin: { type: null, from: '', date: daysAgo(42), price: null } })
    const state = stateOf([fresh, old, plant('PLAIN')], [])

    expect(settlingOf(state, 'NEW')).toMatchObject([{ kind: 'harden', phase: 'waiting' }])
    expect(settlingOf(state, 'PLAIN')).toEqual([])
    expect(today(state)).toEqual(['OLD:harden'])
  })

  test('already used to the air stops it being offered', () => {
    const tc = plant('A', { tissueCulture: true, origin: { type: null, from: '', date: daysAgo(60), price: null } })
    const state = stateOf([tc], [settle('A', 'harden', 'skip', daysAgo(1))])
    expect(settlingOf(state, 'A')).toEqual([])
    expect(today(state)).toEqual([])
  })

  test('hardening off runs four weeks by the calendar, on Today every day of the first three', () => {
    const at = (day: number) => stateOf([plant('A', { tissueCulture: true })], [settle('A', 'harden', 'start', daysAgo(day))])

    expect(hardeningOf(at(0), at(0).plants[0]!)).toMatchObject({ phase: 'running', week: 0, day: 0 })
    expect(hardeningOf(at(9), at(9).plants[0]!)).toMatchObject({ week: 1 })
    expect(today(at(20))).toEqual(['A:harden'])
    // The fourth week asks once, on its first day, and then leaves the lid off.
    expect(today(at(21))).toEqual(['A:harden'])
    expect(today(at(22))).toEqual([])
    expect(settlingOf(at(28), 'A')).toEqual([])
  })

  test('a tick is for today only, and is done for today', () => {
    const state = stateOf(
      [plant('A')],
      [settle('A', 'harden', 'start', daysAgo(3)), aired('A', daysAgo(1)), aired('A', daysAgo(0))],
    )
    const [item] = settlingToday(state)
    expect(item && doneToday(item)).toBe(true)

    const yesterdayOnly = stateOf([plant('A')], [settle('A', 'harden', 'start', daysAgo(3)), aired('A', daysAgo(1))])
    const [open] = settlingToday(yesterdayOnly)
    expect(open && doneToday(open)).toBe(false)
  })

  test('into pon is due every third day, and stays on Today, ticked, once watered', () => {
    const started = settle('A', 'pon', 'start', daysAgo(7))
    const due = stateOf([plant('A')], [started, water('A', daysAgo(3))])
    expect(intoPonOf(due, due.plants[0]!)).toMatchObject({ due: true, nextIn: 0 })

    const notYet = stateOf([plant('A')], [started, water('A', daysAgo(2))])
    expect(intoPonOf(notYet, notYet.plants[0]!)).toMatchObject({ due: false, nextIn: 1 })
    expect(today(notYet)).toEqual([])

    const done = stateOf([plant('A')], [started, water('A', daysAgo(3)), water('A', daysAgo(0))])
    const [item] = settlingToday(done)
    expect(item?.kind).toBe('pon')
    expect(item && doneToday(item)).toBe(true)
  })

  test('the day of the repot is not a day behind', () => {
    const state = stateOf([plant('A')], [settle('A', 'pon', 'start', daysAgo(0))])
    expect(intoPonOf(state, state.plants[0]!)).toMatchObject({ due: false, nextIn: 3 })
  })

  test('two weeks longer moves the end, and the end is a milestone', () => {
    const ended = stateOf([plant('A')], [settle('A', 'pon', 'start', daysAgo(43))])
    expect(intoPonOf(ended, ended.plants[0]!)).toBeNull()
    expect(milestonesOf(ended, 'A').map((line) => line.title)).toContain('Settled into pon')

    const longer = stateOf(
      [plant('A')],
      [settle('A', 'pon', 'start', daysAgo(43)), settle('A', 'pon', 'longer', daysAgo(2))],
    )
    expect(intoPonOf(longer, longer.plants[0]!)).toMatchObject({ length: 56 })
    expect(milestonesOf(longer, 'A').map((line) => line.title)).not.toContain('Settled into pon')
  })

  test('into pon ends early: stopped by hand, or repotted out of passive hydro', () => {
    const started = settle('A', 'pon', 'start', daysAgo(10))
    const repot = (toSystem: string, date: string): PlantEvent =>
      ({ id: id(), type: 'repot', plantCode: 'A', date, fromSize: 12, toSize: 12, mediumId: null, reason: '', toSystem }) as PlantEvent

    const stopped = stateOf([plant('A')], [started, settle('A', 'pon', 'skip', daysAgo(1))])
    expect(intoPonOf(stopped, stopped.plants[0]!)).toBeNull()

    const backToSoil = stateOf([plant('A')], [repot('passive-hydro', started.date), started, repot('soil', daysAgo(1))])
    expect(intoPonOf(backToSoil, backToSoil.plants[0]!)).toBeNull()

    // The repot that began it does not end it, nor does a later one into a bigger pon pot.
    const stillPon = stateOf([plant('A')], [repot('passive-hydro', started.date), started, repot('passive-hydro', daysAgo(1))])
    expect(intoPonOf(stillPon, stillPon.plants[0]!)).not.toBeNull()

    const oldBackToSoil = stateOf([plant('A')], [settle('A', 'pon', 'start', daysAgo(50)), repot('soil', daysAgo(20))])
    expect(milestonesOf(oldBackToSoil, 'A').map((line) => line.title)).not.toContain('Settled into pon')
  })

  test('quarantine is the place: it counts from arriving, says when, and ends by moving', () => {
    const arrived = (back: number) => ({ type: null, from: '', date: daysAgo(back), price: null })
    const up = plant('UP', { locationId: 'attic', origin: arrived(30) })
    const recent = plant('RECENT', { locationId: 'attic', origin: arrived(5) })
    const down = plant('DOWN', { locationId: null, origin: arrived(30) })
    const state = stateOf([up, recent, down], [], [attic])

    expect(quarantineOf(state, up)).toMatchObject({ day: 30, length: 28 })
    expect(quarantineOf(state, down)).toBeNull()
    expect(today(state)).toEqual(['UP:quarantine'])
  })

  test('carried up later, it counts from the day it went up; two weeks longer pushes it back', () => {
    const old = plant('A', { locationId: 'attic', origin: { type: null, from: '', date: daysAgo(400), price: null } })
    const movedUp = stateOf([old], [settle('A', 'quarantine', 'start', daysAgo(10))], [attic])
    expect(quarantineOf(movedUp, old)).toMatchObject({ day: 10 })
    expect(today(movedUp)).toEqual([])

    const longer = stateOf(
      [old],
      [settle('A', 'quarantine', 'start', daysAgo(30)), settle('A', 'quarantine', 'longer', daysAgo(1))],
      [attic],
    )
    expect(quarantineOf(longer, old)).toMatchObject({ length: 42 })
    expect(today(longer)).toEqual([])
  })

  test('two weeks longer counts for a plant that was standing there before it was a quarantine', () => {
    const before = plant('A', { locationId: 'attic', origin: { type: null, from: '', date: daysAgo(30), price: null } })
    const state = stateOf([before], [settle('A', 'quarantine', 'longer', daysAgo(0))], [attic])
    expect(quarantineOf(state, before)).toMatchObject({ day: 30, length: 42 })
    expect(today(state)).toEqual([])
  })

  test('two weeks longer is not offered again until those two weeks are up', () => {
    const up = plant('A', { locationId: 'attic', origin: { type: null, from: '', date: daysAgo(30), price: null } })
    const running = stateOf([up], [settle('A', 'quarantine', 'longer', daysAgo(1))], [attic])
    expect(quarantineOf(running, up)).toMatchObject({ extended: true })

    const over = stateOf([up], [settle('A', 'quarantine', 'longer', daysAgo(20))], [attic])
    const after = { ...up, origin: { ...up.origin, date: daysAgo(45) } }
    expect(quarantineOf(stateOf([after], [...over.events], [attic]), after)).toMatchObject({ extended: false, length: 42 })

    const pon = stateOf([plant('B')], [settle('B', 'pon', 'start', daysAgo(40)), settle('B', 'pon', 'longer', daysAgo(1))])
    expect(intoPonOf(pon, pon.plants[0]!)).toMatchObject({ extended: true, length: 56 })
  })

  test('a place that is no longer a quarantine holds nobody', () => {
    const state = stateOf(
      [plant('A', { locationId: 'attic' })],
      [],
      [{ ...attic, quarantineWeeks: null }],
    )
    expect(settlingOf(state, 'A')).toEqual([])
  })
})

test.describe('cachepots and the lid', () => {
  test('a plant under its lid has no cachepot to empty', () => {
    const at = '2026-01-01T00:00:00.000Z'
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    yesterday.setHours(12, 0, 0, 0)
    const plant = (code: string, extra: Partial<Plant> = {}): Plant => ({
      code, name: code, genus: 'Anthurium', species: '', cross: '', cultivar: '', variegation: '',
      locationId: null, system: 'soil', potSize: null, mediumId: null,
      origin: { type: null, from: '', date: null, price: null }, parent: null,
      status: 'active', wish: false, wishNote: '', createdAt: at, updatedAt: at, ...extra,
    })
    const state: State = {
      status: 'ready',
      plants: [plant('TC', { tissueCulture: true }), plant('PLAIN')],
      events: ['TC', 'PLAIN'].map((code, index) => ({
        id: `w${index}`, type: 'water', plantCode: code, date: yesterday.toISOString(), fertilized: true,
      })),
      vocab: [],
      sachets: null,
      sachetsDownAt: null,
      lastBackupAt: null,
    }
    expect(potsToEmpty(state).map((pot) => pot.plant.code)).toEqual(['PLAIN'])
  })
})

test.describe('the wishlist order', () => {
  const at = '2026-01-01T00:00:00.000Z'
  const wish = (code: string, genus: string, wishRank?: number): Plant => ({
    code, name: '', genus, species: '', cross: '', cultivar: '', variegation: '',
    locationId: null, system: 'soil', potSize: null, mediumId: null,
    origin: { type: null, from: '', date: null, price: null }, parent: null,
    status: 'active', wish: true, wishNote: '', createdAt: at, updatedAt: at,
    ...(wishRank === undefined ? {} : { wishRank }),
  })
  const codes = (plants: Plant[]) => plants.map((plant) => plant.code)
  const apply = (plants: Plant[], ranks: Map<string, number>) =>
    plants
      .map((plant) => (ranks.has(plant.code) ? { ...plant, wishRank: ranks.get(plant.code)! } : plant))
      .sort(compareWishes)

  test('wishes nobody has ordered yet stay in the order of their names', () => {
    const list = [wish('C', 'Hoya'), wish('A', 'Anthurium'), wish('B', 'Begonia')].sort(compareWishes)
    expect(codes(list)).toEqual(['A', 'B', 'C'])
    expect(rankForNewWish(list)).toBeUndefined()
  })

  test('the first move writes the whole order down', () => {
    const list = [wish('A', 'Anthurium'), wish('B', 'Begonia'), wish('C', 'Hoya')]
    const ranks = ranksForMove(list, 'C', 0)
    expect([...ranks.entries()]).toEqual([['C', 1], ['A', 2], ['B', 3]])
    expect(codes(apply(list, ranks))).toEqual(['C', 'A', 'B'])
  })

  test('after that a move writes only the wish that moved', () => {
    const list = [wish('A', 'Hoya', 1), wish('B', 'Hoya', 2), wish('C', 'Hoya', 3)]
    expect([...ranksForMove(list, 'C', 1)]).toEqual([['C', 1.5]])
    expect([...ranksForMove(list, 'C', 0)]).toEqual([['C', 0]])
    expect([...ranksForMove(list, 'A', 2)]).toEqual([['A', 4]])
    expect(ranksForMove(list, 'B', 1).size).toBe(0)
  })

  test('a new wish goes to the bottom once there is an order', () => {
    expect(rankForNewWish([wish('A', 'Hoya', 1), wish('B', 'Hoya', 2.5)])).toBe(3.5)
  })

  test('a gap that has run out is numbered again rather than reused', () => {
    let list = [wish('A', 'Hoya', 1), wish('B', 'Hoya', 2), wish('C', 'Hoya', 3)]
    // Keep wedging the last wish in second place until the halving gives up.
    for (let round = 0; round < 80; round += 1) {
      const last = list[list.length - 1]!.code
      list = apply(list, ranksForMove(list, last, 1))
      const ranks = list.map((plant) => plant.wishRank!)
      expect(new Set(ranks).size).toBe(ranks.length)
    }
  })
})

test.describe('a damaged backup', () => {
  const file = (patch: object) =>
    JSON.stringify({ format: 'florarithm', version: 3, plants: [], events: [], vocab: [], ...patch })

  test('is refused whole, and says which record', () => {
    expect(() => parseBackup(file({ plants: [null] }))).toThrow(/plant 1 of 1/)
    expect(() =>
      parseBackup(file({ events: [{ id: 'a', plantCode: 'X', type: 'water', date: 'yesterday' }] })),
    ).toThrow(/entry 1 of 1/)
    expect(() => parseBackup(file({ vocab: [{ id: 'a' }] }))).toThrow(/list item 1 of 1/)
  })

  test('a plant that only misses fields is filled in', () => {
    const [plant] = parseBackup(file({ plants: [{ code: 'MON-1234', origin: { date: 'x' } }] })).plants
    expect(plant).toMatchObject({
      name: 'MON-1234',
      cultivar: '',
      wishNote: '',
      origin: { type: null, from: '', date: null, price: null },
    })
    expect(Date.parse(plant!.createdAt)).toBe(0)
  })
})

test.describe('the back of a packet', () => {
  test('a full stop ends a sentence, except where it does not', () => {
    expect(openingOf('Those long velvet leaves. Saw one in Leiden.')).toEqual([
      'Those long velvet leaves.',
      'Saw one in Leiden.',
    ])
    expect(openingOf('Ask Jan. He has one.')).toEqual(['Ask Jan.', 'He has one.'])
    expect(openingOf('Yes! please')).toEqual(['Yes!', 'please'])
    for (const one of ['Seen at St. Pancras', 'Like A. warocqueanum', 'It is approx. Half the size', 'Only one.', 'One'])
      expect(openingOf(one), one).toBeNull()
    expect(endsSentence('one.', undefined)).toBe(false)
  })

  test('a line does not end after the first word of a sentence, or in a name', () => {
    expect(bindWords('Hung there. Ask what it is.')).toBe('Hung there. Ask\u00a0what it is.')
    expect(bindWords('Seen at St. Pancras today')).toBe('Seen at St.\u00a0Pancras today')
  })

  test('a note is cut at a word one can stop at', () => {
    const upTo = (length: number) => (text: string) => text.length <= length
    expect(cutWords('Could have the planter by the window', upTo(31))).toBe('Could have the planter…')
    expect(cutWords('Let it fill slowly. Ask at the fair', upTo(24))).toBe('Let it fill slowly…')
  })

  test('the stamp is as long for every day', () => {
    expect(formatStamp('2026-09-02T12:00:00')).toBe('02 SEP 2026')
    expect(formatStamp('2025-11-13T12:00:00')).toBe('13 NOV 2025')
  })
})

test.describe('type', () => {
  test('every size is a step of the ramp, in the app and on the shelves', () => {
    const strays: string[] = []
    const steps = new Set([14, 15, 16, 18, 20, 23, 28, 36, 44])
    const check = (file: string, pattern: RegExp) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          for (const [found, size, unit] of line.matchAll(pattern)) {
            if (unit !== 'px' || !steps.has(Number(size))) strays.push(`${file}:${index + 1}  ${found}`)
          }
        })

    // A size in brackets is one nobody named.
    for (const file of sources('src')) check(file, /text-\[([\d.]+)(rem|px|em)\]/g)
    check('src/scene.css', /(?:font-size|--f): *([\d.]+)(px|rem|em)/g)

    // The one exception, and only once: the date stamped on the back of a
    // packet, in capitals. The sheet behind it has the date to read.
    const stamp = strays.findIndex((stray) => stray.startsWith('src/scene.css') && stray.endsWith('font-size: 10px'))
    expect(stamp).toBeGreaterThanOrEqual(0)
    strays.splice(stamp, 1)

    expect(strays, 'off the type ramp: see Typography in DESIGN.md').toEqual([])
  })

  test('the Latin of a name leans, a cultivar and its variegation do not', () => {
    const name = { genus: 'Alocasia', species: 'baginda', cultivar: 'Dragon Scale', variegation: 'albo' }
    expect(speciesParts(name)).toEqual({ latin: 'Alocasia baginda', rest: "'Dragon Scale' albo" })
    expect(speciesParts({ ...name, species: '', cross: 'a × b' }).latin).toBe('Alocasia (a × b)')
    expect(speciesParts({ ...name, genus: '', species: '', variegation: '' })).toEqual({
      latin: '',
      rest: "'Dragon Scale'",
    })
  })
})

test('a wish with a drawing of its own does not get the one of its genus', () => {
  const kind = (genus: string, species: string, cultivar = '') =>
    kindOf({ genus, species, cross: '', cultivar })
  expect(kind('Scindapsus', 'pictus', 'Junjung Buih')).toBe('scindapsus-junjung-buih')
  expect(kind('Scindapsus', 'pictus', 'Exotica')).toBe('scindapsus-pictus')
  expect(kind('Scindapsus', 'hederaceus', 'Blue Albo')).toBe('scindapsus-blue-albo')
  expect(kind('Scindapsus', '', 'Unicorn')).toBe('scindapsus-unicorn')
  expect(kind('Scindapsus', 'treubii', 'Dark Form')).toBe('scindapsus')
  expect(kind('Alocasia', '', 'Green Unicorn')).toBe('alocasia-green-unicorn')
  expect(kind('Alocasia', 'azlanii')).toBe('alocasia-azlanii')
  expect(kind('Alocasia', 'cuprea', 'Golden Latte')).toBe('alocasia-golden-latte')
  expect(kind('Alocasia', 'cuprea')).toBe('alocasia-cuprea')
  expect(kind('Anthurium', '', 'Hobgoblin')).toBe('anthurium-hobgoblin')
  expect(kind('Anthurium', '', 'Pterodactyl')).toBe('anthurium-pterodactyl')
  expect(kind('Zamioculcas', 'zamiifolia', 'Raven')).toBe('zamioculcas-raven')
  expect(kind('Aspidistra', 'elatior')).toBe('aspidistra')
})

test.describe('the evening', () => {
  const night = readFileSync('src/night.css', 'utf8')
  const token = (name: string) => {
    const found = night.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))
    if (!found) throw new Error(`no ${name} in night.css`)
    return found[1]!
  }
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a: string, b: string) => {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number]
    return (light + 0.05) / (dark + 0.05)
  }
  const walls = ['wall', ...PAINTS.map((paint) => `paint-${paint.toLowerCase()}`)]

  test('every paint of the day has one for the evening', () => {
    for (const wall of walls) expect(token(wall), wall).toBeTruthy()
  })

  test('what is written on a wall, a page or wood can be read', () => {
    for (const ground of [...walls, 'paper', 'surface', 'sunk', 'wood']) {
      expect(contrast(token('ink'), token(ground)), `ink on ${ground}`).toBeGreaterThanOrEqual(4.5)
    }
    for (const ground of ['paper', 'surface', 'sunk', 'wall']) {
      expect(contrast(token('ink-muted'), token(ground)), `muted on ${ground}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('days late can be read on every wall, by day and in the evening', () => {
    const day = readFileSync('src/styles.css', 'utf8')
    const byDay = (name: string) => day.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))![1]!
    for (const ground of [...walls, 'paper']) {
      expect(contrast(byDay('late'), byDay(ground)), `${ground} by day`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(token('late'), token(ground)), `${ground} by night`).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('no leaf goes under in the wall behind it, and its fold stays', () => {
    for (const id of KIND_IDS) {
      for (const green of KINDS[id].greens) {
        const [lit, shaded, vein] = nightGreen(green)
        expect(lightness(shaded), id).toBeGreaterThanOrEqual(0.455)
        expect(lightness(lit) - lightness(shaded), `${id}: the fold`).toBeGreaterThan(0.03)
        expect(vein).toBe(green[2])
        // Light enough by day is the same by night.
        if (lightness(green[1]) >= 0.62) expect([lit, shaded]).toEqual([green[0], green[1]])
        for (const wall of walls) {
          expect(contrast(lit, token(wall)), `${id} on ${wall}`).toBeGreaterThanOrEqual(1.25)
        }
      }
    }
  })
})
