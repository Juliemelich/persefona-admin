// Shared by the lists whose rows staff add, move and remove (RepeatableList, RepeatableGroup) and
// by OrderList.

let last_key = 0

// A key unique on the page, so a row keeps its elements, focus included, while rows move.
export function next_key() {
  last_key += 1
  return last_key
}

// A copy of `items` with the item at `from` moved to `to`. Indexes out of range change nothing.
export function move_item<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return items
  }
  const moved = [...items]
  const [item] = moved.splice(from, 1)
  moved.splice(to, 0, item)
  return moved
}

// A copy of `items` without the item at `index`.
export function remove_item<T>(items: T[], index: number): T[] {
  return items.filter((_, candidate) => candidate !== index)
}

// The row that takes the focus once the row at `index` is removed: the one now in its place, the
// one before when the last row went, or none when the list is empty.
export function get_focus_index_after_remove(index: number, remaining: number) {
  if (remaining === 0) {
    return null
  }
  return Math.min(index, remaining - 1)
}

// Whether the spoken Czech genitive of `count` takes „ze“ rather than „z“: „ze šesti“, „z pěti“.
// Decided by the first word: the tens from 20, else the number itself; hundreds start with „sta“.
function takes_ze(count: number) {
  if (count >= 100) {
    return true
  }
  const first_word = count >= 20 ? Math.floor(count / 10) * 10 : count
  return [2, 3, 4, 6, 7, 12, 13, 14, 16, 17, 20, 30, 40, 60, 70].includes(first_word)
}

// Czech place in a list: „na 3. místě ze 6“.
export function describe_place(index: number, count: number) {
  return `na ${index + 1}. místě ${takes_ze(count) ? 'ze' : 'z'} ${count}`
}

// Focuses the element after Svelte has updated the page, when it exists.
export function focus_element(id: string, select = '') {
  const element = document.getElementById(id)
  const target = select ? element?.querySelector<HTMLElement>(select) : element
  target?.focus()
}
