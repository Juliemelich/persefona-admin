// A half-typed date or time reads as '', the same as an empty field. `Input` reports it as
// `is_incomplete`; without a message it would be saved as empty without a word.
export const INCOMPLETE_DATE_MESSAGE = 'Datum není celé. Doplňte den, měsíc i rok.'
export const INCOMPLETE_OPTIONAL_DATE_MESSAGE =
  'Datum není celé. Doplňte den, měsíc i rok, nebo ho vymažte.'
export const INCOMPLETE_TIME_MESSAGE = 'Čas není celý. Doplňte hodiny i minuty.'
