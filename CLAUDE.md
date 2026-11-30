# persefona-admin

SvelteKit SPA administration for Persefona. Stage B adds Czech article management. Current milestone: authenticated article list with drafts and published articles clearly distinguished. Later milestones add article create/edit and lifecycle actions. Do not implement images, English translations, or other website sections.

## Reference and conventions

Use `M2safe/m2safe-admin` as the primary UX, component, and dependency reference. Use `adapter-static` with `fallback: 'index.html'`, `export const ssr = false`, Svelte 5 runes, TypeScript strict, Tailwind 4, existing SvelteKit/Vitest/Playwright tooling, and the same package versions/configuration conventions as the local reference. Match repository conventions: TypeScript variables/functions `snake_case`, types PascalCase, Svelte components PascalCase, two-space indentation, single quotes, no semicolons, Prettier `printWidth: 100` and Tailwind class sorting. Use existing patterns/components rather than adding dependencies.

## Authentication and safety

- API base URL is configured via `PUBLIC_API_BASE_URL`.
- API session is cookie-based: Secure, HttpOnly, SameSite=Lax. Never store tokens in localStorage/sessionStorage or expose them to JavaScript.
- Cross-origin requests include credentials. The API uses explicit CORS allowlists.
- Every mutating request sends `X-Requested-With`; do not build form CSRF tokens.
- Keep login page accessible without a session; redirect unauthenticated protected routes to `/login`; after successful login show the empty admin shell.
- Production origins: `admin.persefona.cz` and `api.persefona.cz`.

## Local ports

Use admin 5174, API `PUBLIC_API_BASE_URL=http://localhost:3001`, PostgreSQL 5434, Valkey 6380, and Garage 9001. Locally, the API CORS allowlist is `http://localhost:5174`; production origins must be listed explicitly, never as a wildcard.

## Visual design and accessibility

Copy the complete color-token names/values from the `@theme` block of `persefona-webapp/src/app.css`; preserve names and define admin surface roles on top. Follow the public site's contrast rules: brand orange is a surface/accent, not text on light backgrounds. Keep the interface simple, clear, and minimalist. WCAG 2.2 AA applies, including keyboard navigation, visible focus, labels, and error states.

## Article content contract

The API `content_html` allowlist is exactly `p`, `br`, `strong`, `em`, `h2`, `h3`, `ul`, `ol`, `li`, `blockquote`, and `a[href]` with only `http`, `https`, and `mailto` schemes. No other elements or attributes are allowed.

When article editing is implemented, TipTap extensions and marks must match this API allowlist exactly. The editor configuration and API sanitizer are one binding contract: do not enable formatting the API will remove, and do not broaden the API without updating the editor and both repositories' tests and documentation together.

## Commands and Git

Use the reference package scripts; required checks are `npm run lint` and `npm run check`. Work on local `main`; do not create branches, configure remotes, access GitHub, or push. Stage reviewed changes and show the staged diff; commit only after explicit user approval. Do not put secrets in tracked files. `npm run dev` should be started only when requested for verification and stopped afterward.
