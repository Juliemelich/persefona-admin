# persefona-admin

Administration of Persefona: a SvelteKit SPA (`adapter-static`, `fallback: 'index.html'`,
`ssr = false`). The current scope is the login page, the shell shown after login, Czech articles
at `/articles` (list, create, edit, publish, unpublish, delete and cover image) and the signed-in
staff member's own profile at `/profile`.

The shared workflow for the three Persefona repos is in
`persefona-api/docs/_navrh/00-pracovni-postup.md`.

## Setup

```sh
npm ci
cp .env.example .env   # then set PUBLIC_API_BASE_URL
npm run dev
```

`PUBLIC_API_BASE_URL` is the origin the browser calls the API at, without a trailing slash:
`http://localhost:3001` locally. In a deployment it is the address of the admin itself, e.g.
`https://admin.persefona.cz`, because nginx forwards `/v1/*` to the API (see Deployment).

Local ports are fixed to avoid colliding with M2safe: admin 5174, API 3001,
PostgreSQL 5434, Valkey 6380, and Garage 9001. The API CORS allowlist must include
`http://localhost:5174` for the local admin.

## Deployment

The Railway steps are in `persefona-api/deploy/railway/README.md`. nginx in the image serves the SPA
and forwards `/v1/*` to the private address of the API (`API_UPSTREAM`). Path, cookies and
`X-Real-IP` pass unchanged, so the session cookies belong to the address of the admin and the login
works on any domain, `*.up.railway.app` included. The container refuses to start without
`API_UPSTREAM`. Images and PDFs of published records come from the public address of the API.

| Variable              | When            | Value                                                              |
| --------------------- | --------------- | ------------------------------------------------------------------ |
| `PUBLIC_API_BASE_URL` | build           | address of the admin itself, e.g. `https://admin.persefona.cz`     |
| `PUBLIC_WEB_BASE_URL` | build, optional | address of the public website                                      |
| `API_UPSTREAM`        | start           | e.g. `http://api.railway.internal:3001`, no path or trailing slash |
| `PORT`                | start           | `80` by default; on Railway set it, the healthcheck uses it        |

The URL is public and built into the SPA; changing it requires a rebuild, not just changing
nginx's runtime environment. Do not pass credentials or API keys to this build.

Set `PUBLIC_WEB_BASE_URL` the same way: the origin of the public website without a trailing slash,
used for the „Zobrazit na webu“ links (locally `http://localhost:5175`). It is optional; without
it the links are left out. The production address is still to be confirmed by the client
(`persefona-api/docs/_navrh/03-otevrene-otazky.md`, before production, question 4).

```sh
docker build \
  --build-arg PUBLIC_API_BASE_URL=http://localhost:8080 \
  --build-arg PUBLIC_WEB_BASE_URL=http://localhost:5175 \
  -t persefona-admin:local .
docker run --rm -p 127.0.0.1:8080:80 \
  -e API_UPSTREAM=http://host.docker.internal:3001 persefona-admin:local
```

nginx returns the SPA for direct visits such as `/articles/15`. The client still checks the
session and redirects an unauthenticated visitor to `/login`. Missing assets return `404`;
fingerprinted assets are cached long-term, while the HTML and `/_app/env.js` are revalidated. Every
response carries `X-Robots-Tag: noindex, nofollow`. The access log has no IP address, browser or
referrer. The configuration is `nginx.conf.template`; uploads up to 40 MB pass to the API, which
applies its own limits.

## Scripts

- `npm run dev` / `npm run build` / `npm run preview`
- `npm run lint` - Prettier check and ESLint
- `npm run check` - `svelte-check` (TypeScript strict)
- `npm run test:unit` - Vitest; `npm run test:e2e` - Playwright

## Authentication

- The session lives in Secure, HttpOnly, SameSite=Lax cookies set by the API. The app never sees
  or stores a token - nothing goes to `localStorage` or `sessionStorage`.
- Every request goes through `src/lib/api/fetch.ts` with `credentials: 'include'`. Every mutating
  request (anything but GET/HEAD/OPTIONS) sends `X-Requested-With: XMLHttpRequest`, which the API
  requires in place of a CSRF token.
- Login posts to `POST /v1/auth/staff/login`, then confirms the session with
  `GET /v1/auth/staff/userinfo`. Logout is `POST /v1/auth/staff/logout`.
- A 401 from any other endpoint triggers one `POST /v1/auth/staff/refresh` (credentials included,
  `X-Requested-With` set) and, if it succeeds, one retry of the original request. Concurrent 401s
  share the same in-flight refresh. If the refresh fails, or the retry returns 401 again, the
  signed-in user is cleared and the app navigates to `/login`. Only an explicit login request can
  reach the API from that tab until login succeeds. A non-secret signed-out marker (not a token or
  user data) in `sessionStorage` keeps this guard in place on reload. 401s from login, refresh and
  logout are never refreshed.
- The root `+layout.ts` checks the session on each load unless it has already been ended. Without
  a session it redirects protected routes to `/login`; `/login` with a session redirects to `/`.

## Pages and documents

`/documents` lists text pages and PDF documents together. Each has one form: a document is a PDF, a
title and the places of the website that link to it, a page adds the lead, the text and its
attachments. „Zveřejnit“ saves everything and publishes, „Uložit jako koncept“ only saves.
`/documents/order` changes the order of the links on the website. The API contract is in the
`persefona-api` README („Pages, documents and placements“), the rules for changes in `CLAUDE.md`.

## Articles

`/articles` lists drafts and published articles in two separate tables from
`GET /v1/admin/articles?status=…`. The API pages by `limit` (max 100) and `offset` without a
total, so each status is read page by page until a page comes back shorter than 100. The lists are
shown only once every page of both has loaded; if any page fails, the page shows an error instead
of a partial list.

`/articles/new` creates a draft (`POST /v1/admin/articles`) and `/articles/{id}` edits a draft or a
published article (`GET`/`PUT /v1/admin/articles/{id}`). Title, perex and content are required on
every save. The API generates the slug (it stops following the title after the first
publication), so the app never sends one and only shows the slug the API returns. Unsaved edits
live only in page memory. The list offers publishing, unpublishing and deleting; unpublishing and
deleting ask for confirmation first.

The forms have no reading time field and never send `reading_minutes`: the API computes it from
the content on every create and update, and returns it with the article.

The body editor is TipTap, assembled from individual extensions in `src/lib/tiptap/article-editor.ts`
(no StarterKit). Its schema must match the API `content_html` allowlist exactly: `p`, `br`,
`strong`, `em`, `h2`, `h3`, `ul`, `ol`, `li`, `blockquote` and `a` with only `href` using `http`,
`https` or `mailto`. Blockquote and hard break are small local nodes on `@tiptap/core`.
`src/lib/tiptap/article-editor.svelte.spec.ts` renders every node, mark and attribute of the real
editor and fails on anything outside that allowlist.

## Design

`src/app.css` holds the colour tokens of `persefona-webapp/src/app.css` verbatim plus
admin role tokens (`--color-admin-*`) on top of them; components paint only with the role tokens.
The brand orange is a surface or accent, never text on a light ground. The UI targets WCAG 2.2 AA.
