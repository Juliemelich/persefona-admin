import { describe, expect, it } from 'vitest'
import { has_same_placements, merge_order, to_linked_item } from './placements'

const item = (id: string) => to_linked_item('page', { id, title: id, status: 'published' })

describe('places', () => {
  it('compares the ticked places whatever order they were ticked in', () => {
    expect(has_same_placements(['education', 'legal'], ['legal', 'education'])).toBe(true)
    expect(has_same_placements(['legal'], ['legal', 'help_anger'])).toBe(false)
  })

  it('saves an order without undoing what was added or removed meanwhile', () => {
    const merged = merge_order([item('3'), item('1'), item('2')], [item('1'), item('3'), item('9')])
    expect(merged.map(({ record_id }) => record_id)).toEqual(['3', '1', '9'])
  })
})
