import { describe, expect, it } from 'vitest'
import { describe_place, get_focus_index_after_remove, move_item, remove_item } from './repeatable'

describe('move_item', () => {
  it('moves an item without changing the original list', () => {
    const items = ['a', 'b', 'c']

    expect(move_item(items, 0, 2)).toEqual(['b', 'c', 'a'])
    expect(move_item(items, 2, 1)).toEqual(['a', 'c', 'b'])
    expect(items).toEqual(['a', 'b', 'c'])
  })

  it('ignores moves past either end', () => {
    expect(move_item(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    expect(move_item(['a', 'b'], 1, 2)).toEqual(['a', 'b'])
  })
})

describe('remove_item', () => {
  it('removes the item at the index', () => {
    expect(remove_item(['a', 'b', 'c'], 1)).toEqual(['a', 'c'])
  })
})

describe('get_focus_index_after_remove', () => {
  it('moves the focus to the row now in place, the one before, or nowhere', () => {
    expect(get_focus_index_after_remove(1, 3)).toBe(1)
    expect(get_focus_index_after_remove(3, 3)).toBe(2)
    expect(get_focus_index_after_remove(0, 0)).toBeNull()
  })
})

describe('describe_place', () => {
  it('says the place in Czech with z or ze as spoken', () => {
    expect(describe_place(2, 6)).toBe('na 3. místě ze 6')
    expect(describe_place(0, 5)).toBe('na 1. místě z 5')
    expect(describe_place(0, 2)).toBe('na 1. místě ze 2')
    expect(describe_place(9, 11)).toBe('na 10. místě z 11')
    expect(describe_place(9, 23)).toBe('na 10. místě ze 23')
  })
})
