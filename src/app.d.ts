// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
  namespace App {
    // interface Error {}
    // interface Locals {}
    // interface PageData {}
    interface PageState {
      // Confirmation shown on the edit page an article was just created from.
      saved_message?: string
    }
    // interface Platform {}
  }
}

export {}
