# persefona-admin

SvelteKit SPA administration for Persefona. It edits the Czech content of the public website. On `main`: articles (list, create/edit, publish/unpublish, delete, cover image) and the staff member's own profile. Further sections come as separate approved tasks; their plan will live in `persefona-api/docs/_navrh/SECTIONS.md`, created in the section analysis task. English translations stay out of scope until decided.

Shared workflow for all three Persefona repos (git, Docker, reference repos, final report): `persefona-api/docs/_navrh/00-pracovni-postup.md`.

## Reference and conventions

Layout and components follow `M2safe/m2safe-admin` and `Resot/resot-admin` (one component family; the m2safe `/about` page with the API `aboutpage` module is the single-page editing pattern). Colours, font and logo are Persefona's. Never adopt their localStorage/Bearer authentication or components that read tokens themselves (such as their `UploadArea`); see the exceptions and the alignment plan in `00-pracovni-postup.md`. Use `adapter-static` with `fallback: 'index.html'`, `export const ssr = false`, Svelte 5 runes, TypeScript strict, Tailwind 4, existing SvelteKit/Vitest/Playwright tooling, and the same package versions/configuration conventions as the local reference. Match repository conventions: TypeScript variables/functions `snake_case`, types PascalCase, Svelte components PascalCase, two-space indentation, single quotes, no semicolons, Prettier `printWidth: 100` and Tailwind class sorting. Use existing patterns/components rather than adding dependencies.

## Authentication and safety

- API base URL is configured via `PUBLIC_API_BASE_URL`.
- API session is cookie-based: Secure, HttpOnly, SameSite=Lax. Never store tokens in localStorage/sessionStorage or expose them to JavaScript.
- Cross-origin requests include credentials. The API uses explicit CORS allowlists.
- Every mutating request sends `X-Requested-With`; do not build form CSRF tokens.
- Keep login page accessible without a session; redirect unauthenticated protected routes to `/login`; after successful login show the admin shell.
- Production origins: `admin.persefona.cz` and `api.persefona.cz`.

## Local ports

Use admin 5174, API `PUBLIC_API_BASE_URL=http://localhost:3001`, PostgreSQL 5434, Valkey 6380, and Garage 9001. Locally, the API CORS allowlist is `http://localhost:5174`; production origins must be listed explicitly, never as a wildcard.

## Visual design and accessibility

Copy the complete color-token names/values from the `@theme` block of `persefona-webapp/src/app.css`; preserve names and define admin surface roles on top. Follow the public site's contrast rules: brand orange is a surface/accent, not text on light backgrounds. Keep the interface simple, clear, and minimalist. WCAG 2.2 AA applies, including keyboard navigation, visible focus, labels, and error states. Verify every UI change at the widths and with the edge-case content listed in the "Responzivita" section of `persefona-api/docs/_navrh/00-pracovni-postup.md`.

## Article content contract

The API `content_html` allowlist is exactly `p`, `br`, `strong`, `em`, `h2`, `h3`, `ul`, `ol`, `li`, `blockquote`, and `a[href]` with only `http`, `https`, and `mailto` schemes. No other elements or attributes are allowed.

The article editor (`src/lib/tiptap/article-editor.ts`) must match this API allowlist exactly; `src/lib/tiptap/article-editor.svelte.spec.ts` enforces it. The editor configuration and API sanitizer are one binding contract: do not enable formatting the API will remove, and do not broaden the API without updating the editor and both repositories' tests and documentation together.

## Commands and Git

Use the reference package scripts; required checks are `npm run lint` and `npm run check`. Git workflow and handoff: see `persefona-api/docs/_navrh/00-pracovni-postup.md`; do not configure remotes or access GitHub. Do not put secrets in tracked files. `npm run dev` should be started only when requested for verification and stopped afterward.
