// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
  namespace App {
    // interface Error {}
    // interface Locals {}
    // interface PageData {}
    interface PageState {
      // What could not be finished on the screen the user was sent away from.
      notice?: { title: string; text: string }
    }
    // interface Platform {}
  }
}

export {}
