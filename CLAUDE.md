# persefona-admin

SvelteKit SPA administration for Persefona. It edits the content of the public website: Czech, and the English translation where a section has one (so far "Kdo jsme", "Kontakty" and the services). On `main`: articles (list, create/edit, publish/unpublish, delete, cover image), links to other media (the „Mediální výstupy“ menu item: list, create/edit, publish/unpublish, delete), courses (list, create/edit, publish/unpublish, delete, the website order), services of "Jak pomáháme" (the „Služby“ menu item: both languages, publish/unpublish, delete, the order of each tab), the texts and photo of the "Vzdělávání" page and course feedbacks (with courses in the „Vzdělávání“ menu group), the "Kdo jsme" page (text, figures, photo), the "Kontakty" page (office hours, directions, outreach), annual reports (list, a draft per year, PDF upload, publish/unpublish, delete), support years with projects and funders (the „Podporují nás“ menu group), text pages, PDF documents and placements (the „Stránky a dokumenty“ menu item) and the staff member's own profile. Shared components for further sections: `UploadArea` (file pick and drop, progress; the page uploads through `api_upload`), `RepeatableList` and `RepeatableGroup` (rows staff add, move and remove), `OrderList` (manual order), `ConfirmDialog` (every destructive action) and `Toaster` (success confirmations only). Further sections come as separate approved tasks; their plan is in `persefona-api/docs/_navrh/SECTIONS.md`. Translations are described under "English translations".

Shared workflow for all three Persefona repos (git, Docker, reference repos, final report): `persefona-api/docs/_navrh/00-pracovni-postup.md`.

## Reference and conventions

Layout and components follow `M2safe/m2safe-admin` and `Resot/resot-admin` (one component family; the m2safe `/about` page with the API `aboutpage` module is the single-page editing pattern). Colours, font and logo are Persefona's. Never adopt their localStorage/Bearer authentication or components that read tokens themselves (such as their `UploadArea`); see the exceptions and the alignment plan in `00-pracovni-postup.md`. Use `adapter-static` with `fallback: 'index.html'`, `export const ssr = false`, Svelte 5 runes, TypeScript strict, Tailwind 4, existing SvelteKit/Vitest/Playwright tooling, and the same package versions/configuration conventions as the local reference. Match repository conventions: TypeScript variables/functions `snake_case`, types PascalCase, Svelte components PascalCase, two-space indentation, single quotes, no semicolons, Prettier `printWidth: 100` and Tailwind class sorting. Use existing patterns/components rather than adding dependencies.

## Authentication and safety

- API base URL is configured via `PUBLIC_API_BASE_URL`.
- API session is cookie-based: Secure, HttpOnly, SameSite=Lax. Never store tokens in localStorage/sessionStorage or expose them to JavaScript.
- In a deployment the admin calls the API at its own address: nginx (`nginx.conf.template`) forwards `/v1/*` to `API_UPSTREAM`, so the cookies are same-site on any domain. Keep the path unchanged (the refresh cookie has `Path=/v1/auth`) and never add a route of the SPA under `/v1`.
- Cross-origin requests (local development) include credentials. The API uses explicit CORS allowlists.
- Every mutating request sends `X-Requested-With`; do not build form CSRF tokens.
- Keep login page accessible without a session; redirect unauthenticated protected routes to `/login`; after successful login show the admin shell.
- Production origins: `admin.persefona.cz` and `api.persefona.cz`.

## Contacts page

`/contacts` edits the office hours with a note, the directions and the outreach text. Phone numbers, e-mails, the address, the helpline hours and the donation account are in the website code on purpose; the page says so. Two warnings must stay: „Doba linky pomoci se tady nemění.“ at the hours and „Nepište konkrétní místa a časy, kde se scházíte s klienty.“ at the outreach text, in both languages. The hours are a `RepeatableGroup` with `can_move={false}`, because the API sorts them by day and time; a lunch break is two rows of the same day. The API messages are translated in `src/lib/contacts/contacts-form.ts` and `contacts-translation-form.ts`.

"Kdo jsme" and "Kontakty" have no draft: a saved Czech text is public at once, so the API refuses a working marker in it. The forms check it too (`has_working_marker`, `WORKING_TEXT_MESSAGE` in `translation.ts`).

## Services

„Služby“ edits the cards of `/jak-pomahame` (`src/routes/services`, rules in `src/lib/services/service-form.ts`). The heading, the tabs, the strip and the calls to action of that page stay in the website code.

- **List:** split by the two tabs of the website, with the status and the English status. Actions are only in the form, not in the list.
- **Form:** `ServiceForm.svelte` serves both languages, `ServiceEditor.svelte` holds the state of one record and its „Česky“ and „English“ tabs; English is available after the first save. For a new service the tab is not preselected, because a service under the wrong tab reaches the wrong people.
- **Buttons:** `RecordActions`, in English too: „Zveřejnit“ saves and publishes in one click. An English text is public only when the Czech one is; the form says so.
- **Moving to the other tab** is a change in the form; the service goes to the end there and the form says so before saving.
- **Order** (`/services/order`): arrows and one „Uložit pořadí“ for both tabs; `merge_order` keeps services somebody added or removed meanwhile.
- **Taking the last service off a tab** warns that visitors will see only a sentence with the phone.
- **The note above the title** has the hint „Akreditaci uvádějte jen ověřenou a v přesném znění.“ It must stay.
- **Details** use the "text with lists" profile. A service without details has no „Více o službě“ button on the website.
- **`LeaveGuard`** asks before leaving with unsaved changes. Every form and order screen uses it. It does not ask on the way to `/login`, so an expired session is never blocked; the logout button asks first through `has_unsaved_changes()` (`src/lib/unsaved-changes.ts`). Call `guard?.allow()` before your own `goto` after saving. A new form belongs in the `FORMS` table of `src/routes/leave-guard.svelte.spec.ts`.
- Every English message of the API `services` package is translated in `src/lib/services/service-messages.ts`; a new or reworded one needs its translation there and in its spec.

## Education page and feedbacks

The „Vzdělávání“ menu group has a plain text heading, as „Podporují nás“, and three screens: „Kurzy“ (`/courses`), „Texty stránky“ (`/education`) and „Zpětné vazby“ (`/feedbacks`).

- **Education page** (`src/lib/education/education-form.ts`): the photo and „Jak kurzy probíhají“, as a draft with „Zveřejnit“. `RecordActions` gets `can_delete={false}`, because the page always exists. The photo is uploaded as soon as it is picked, so its description comes first; removing the photo removes the description too. The reminder that participants must not be recognisable without their consent must stay.
- **Feedbacks** (`FeedbackForm.svelte`, `src/lib/feedbacks/feedback-form.ts`): only real quotes with a written consent. Never add an invented quote, not even as an example in a hint. The signature is a profession or a general description, never a name. The warning about recognising the author must stay.
- **Consent** belongs to the exact wording: a change of the quote, signature or course unticks its confirmation. The API enforces the rule by comparing the texts with the stored ones; send `confirm_consent: true` only when somebody ticked the box since the last save, never because the loaded record was confirmed.
- **Withdrawing a consent** is one button, „Odvolat souhlas a smazat“, and really deletes the record. „Stáhnout z webu“ only hides it and its dialog says so.
- **The quote never goes to the page title, the address or a toast.** The title is „Zpětná vazba č. N“, because the browser history outlives a withdrawn consent. The number is also what the audit keeps.
- **The website shows the first 6 published ones** (`MAX_ON_WEBSITE`); the list, the form and the order screen mark the others „Na web se nevejde“.
- The English messages of the API packages `educationpage` and `coursefeedbacks` are translated in the two form modules above; a new or reworded one needs its translation there and in the spec.

## Media items

„Mediální výstupy“ (`/media`, `MediaForm.svelte`, `src/lib/media/media-form.ts`) are links to interviews, reports and articles in other media, shown on `/aktuality` of the website. One list, one form, no manual order: the API sorts by date.

- **Links only.** Never add an embedded player, a picture, a preview read from the other website or a field for the text of the article.
- **„Vyzkoušet odkaz“** is a link only when the address passes `get_media_url_error`, the same check as in the API; otherwise it is a button that shows the error at the field. It opens a new panel with `rel="noopener noreferrer"`.
- **The hints must stay:** the name of a medium is a proper name written as the medium writes it (its capitals are never checked), and the title is taken over word for word, even with words we do not use.
- **Taking the last published item off the website**, or deleting it, warns that the whole section disappears. The list is read again at that moment; when it cannot be read, the question comes without the warning.
- Every English message of the API `mediaitems` package is translated in `media-form.ts`; a new or reworded one needs its translation there and in its spec.

## Annual reports

A report is created with its year only (1990 to the current year) and gets its PDF on its edit page; „Zveřejnit“ stays disabled until there is a file. The PDF is uploaded as soon as it is picked, through `UploadArea` and `api_upload`; the checklist next to it (no personal data of clients, nothing internal in the file properties) stays, since the API does not strip PDF metadata. „Otevřít PDF“ always uses the staff route `GET /v1/admin/annual-reports/{id}/file` (works for drafts, needs the session cookie), never the public `file_url`, which answers only for published reports; `open_file_in_new_tab` checks the session first so an expired access token is refreshed before the new tab loads. The English API messages for the year and the file are translated in `src/lib/annual-reports/annual-report-form.ts`; a new or reworded message needs its translation there and in the list its spec checks.

## Support years, projects and funders

A support year (2005 to next year, `MIN_SUPPORT_YEAR` and `get_max_support_year` in `src/lib/support/support-messages.ts`) has an intro and an ordered list of projects; the list is edited in the year detail with `OrderList` and saved at once with „Uložit projekty“ (one `PUT` with the full order). Publishing needs saved projects; a published year without projects is not shown on the website, so the list and the detail warn about it. A project may belong to several years; its form (`ProjectForm.svelte`) is shared by `/projects/new` and `/projects/[id]`, dates use `Input type="date"`. A funder used by projects cannot be deleted. The funder logo is uploaded as soon as it is picked; after the pick the page warns, but still uploads, when the logo is narrower than 400 px or its aspect ratio is wider than 6 : 1 or taller than 1 : 2 (it would be small in the 190 × 96 px box of the website); the checks are in `src/lib/support/funder-form.ts`. The preview shows the logo on white and on grey (tokens `--color-admin-preview-light` and `--color-admin-preview-dark`) so transparency is visible. Every English message of the API `support` package is translated in `src/lib/support/support-messages.ts`; a new or reworded message needs its translation there and in `support-messages.spec.ts`.

## Pages, documents and placements

One menu item, „Stránky a dokumenty“, one form per record. Editors must never have to visit a second screen to get a document or a page to the website; keep it that way when adding fields.

- **List** (`/documents`): pages and documents together, with their places and status. The order of the links on the website is on its own screen, `/documents/order`, with one „Uložit pořadí“; `merge_order` keeps links somebody added or removed meanwhile. Moving works with arrows of 44 px by touch and by keyboard.
- **Forms:** `DocumentForm.svelte` (`/documents/files/…`) and `PageForm.svelte` (`/documents/pages/…`). Places are checkboxes (`PlacementFields`), sent as the whole set with `PUT …/{id}/placements`; a new link goes to the end. Rare fields (language, „Platí od“) are under „Další možnosti“ (`MoreOptions`).
- **Buttons** (`RecordActions`): „Zveřejnit“ and „Uložit jako koncept“, on a published record „Uložit změny“ and „Stáhnout z webu“. Both save the whole form first. Publishing without any place is allowed with a warning. A replaced PDF reaches the website only with „Uložit změny“.
- **Saving** (`src/lib/pages/save-document.ts`, `save-page.ts`) is a sequence of requests: texts, files and attachments, places, publishing last. A failed step keeps what is stored and what is typed, and saving again continues without creating duplicates. Any new step must keep both rules.
- **Attachments** (`AttachmentsEditor`): a new PDF or one from the library. Publishing a page publishes its draft attachments too; on a page that is already published only the PDFs added now are published, never a document somebody took off the website.
- **The article editor and its HTML contract** apply to the text of a page. The form compares texts in the editor's own serialization, as "Kdo jsme" does. An H3 before any H2 shows a warning. „Platí od“ is only shown on the website, it schedules nothing.
- **System pages** (`system_key`: `privacy`, `recognise_violence`) keep their address and cannot be deleted; `SYSTEM_PAGE_NOTES` says what the website does with them. `recognise_violence` is shown at `/jak-poznam-nasili`; without a published text the website shows a short sentence with the helpline there, so taking it off the website never breaks the address and the dialog says so. The website makes its list of contents from the H2 headings and adds the contacts at the end. A link to the website itself is entered as the whole address (`https://www.persefona.cz/…`), because the HTML contract has no relative links; on this page the website turns it into a relative one.
- **`PdfChecklist` must stay,** including the line that the server does not read the PDF: neither personal data nor the working text marker in it is found.
- A document that is placed or attached, and a page that is placed, cannot be deleted; the form says what to do first. Taking a record off the website names every place it disappears from (`describe_disappearance`). For a page the dialog also offers „Stáhnout z webu i přílohy“, ticked, only for attachments used nowhere else; the others are named and stay (`src/lib/pages/unpublish-attachments.ts`). Their use is read again before they are taken down, and the page always goes first. Deleting a published page offers the same; what stayed public is then told in the list (`page.state.notice`), because the form is gone.
- A page and a document may share an id, so rows are keyed by kind and id.
- Every English message of the API `pages` package is translated in `src/lib/pages/page-messages.ts`; a new or reworded one needs its translation there and in `page-messages.spec.ts`. The message about broken formatting is shared by every form with an editor (`src/lib/richtext-messages.ts`).

## English translations

A translated page has the tabs „Česky“ and „English“ (`LanguageTabs`) over two forms that stay mounted, so unsaved edits of one language survive a look at the other. Each language is saved and published on its own. The pattern is `AboutTranslationForm.svelte` with `src/lib/about/about-translation-form.ts`. To translate another section:

1. Add the `translations.en` type (`TranslationState` in `src/types/translation.ts` plus the fields) and the `PUT`, `DELETE`, `publish` and `unpublish` calls.
2. Build the form from the shared parts: `TranslationStatusBadge`, `SourceText` (the saved Czech original, read-only, at every field) and `src/lib/translation/translation.ts` (actions, confirmations, the `[PRACOVNÍ TEXT]` and `[WORKING DRAFT]` markers, both refused in every language, shared API messages). A list also shows the badge in a column.
3. English inputs and the editor get `lang="en"`. Say what the website does without the translation.
4. When `is_outdated`, show „Český text se změnil, zkontrolujte překlad.“ and keep „Uložit překlad“ enabled without a change: that save confirms the translation.
5. Every request returns the whole record, Czech included. Run one at a time and carry unsaved English edits over with a function like `follow_saved_translation`.
6. Translate the section's own API messages next to its form and list them in its spec. Messages of the API `translation` package belong to `translation.ts` and `translation.spec.ts`.

## Local ports

Use admin 5174, API `PUBLIC_API_BASE_URL=http://localhost:3001`, PostgreSQL 5434, Valkey 6380, and Garage 9001. Locally, the API CORS allowlist is `http://localhost:5174`; production origins must be listed explicitly, never as a wildcard.

## Visual design and accessibility

Copy the complete color-token names/values from the `@theme` block of `persefona-webapp/src/app.css`; preserve names and define admin surface roles on top. Follow the public site's contrast rules: brand orange is a surface/accent, not text on light backgrounds. Keep the interface simple, clear, and minimalist. WCAG 2.2 AA applies, including keyboard navigation, visible focus, labels, and error states. Verify every UI change at the widths and with the edge-case content listed in the "Responzivita" section of `persefona-api/docs/_navrh/00-pracovni-postup.md`.

- **Lists use `Table.svelte`** with `rows` and `columns`. When the list (not the window) is narrower than `CARDS_BELOW_WIDTH`, it shows cards instead of a table; only one of the two is in the page. Each column says where its value goes on a card (`title`, `status`, `field`, `actions`, `hidden`). Controls in a cell take `is_card` and are 44 px on cards (`size="icon-touch"`, `EditLink`).
- **Half-typed dates and times, numbers with a stray character:** the browser gives an empty value for them, so bind `is_incomplete` of `Input` and refuse to save with a message from `src/lib/incomplete-input.ts`.
- **Wording:** the editors read `Zveřejnit` / `Zveřejněno`, never "Publikovat" / "Publikováno".

## HTML content contract

The API sanitizes formatted text in `internal/richtext` with one allowlist per profile. Each profile and its TipTap editor configuration are one binding contract: do not enable formatting the API will remove, and do not broaden the API without updating the editor and both repositories' tests and documentation together.

### Article profile

The API `content_html` allowlist (`richtext.SanitizeArticleHTML`) is exactly `p`, `br`, `strong`, `em`, `h2`, `h3`, `ul`, `ol`, `li`, `blockquote`, and `a[href]` with only `http`, `https`, and `mailto` schemes. No other elements or attributes are allowed.

The article editor (`src/lib/tiptap/article-editor.ts`) must match this API allowlist exactly; `src/lib/tiptap/article-editor.svelte.spec.ts` enforces it.

### "Kdo jsme" profile

The API `text_html` allowlist of the "Kdo jsme" page (`richtext.SanitizeAboutHTML`) is a strict subset of the article profile: exactly `p`, `br`, `strong`, `em`, and `a[href]` with only `http`, `https`, and `mailto` schemes. No headings, lists or quotes (the website sets the text in two columns) and no relative links: the link to the annual reports is a fixed sentence in the website code, not part of the text. The page editor (`src/lib/tiptap/about-editor.ts`, used through `RichTextEditor` with `profile="about"`) offers only Bold, Italic and Link; `src/lib/tiptap/about-editor.svelte.spec.ts` pins it to this subset. Both editor specs share the contract check in `src/lib/tiptap/contract-report.ts`.

### "Text with lists" profile

The contacts page texts and the details of services (`richtext.SanitizeListHTML`) allow exactly `p`, `br`, `strong`, `em`, `ul`, `ol`, `li`, and `a[href]` with only `http`, `https`, and `mailto` schemes. No headings or quotes: the website gives each text its heading. The editor is `src/lib/tiptap/list-editor.ts` (`RichTextEditor` with `profile="list"`), pinned by `src/lib/tiptap/list-editor.svelte.spec.ts`; `SourceText` needs the same `profile`.

## Commands and Git

Use the reference package scripts; required checks are `npm run lint` and `npm run check`. Git workflow and handoff: see `persefona-api/docs/_navrh/00-pracovni-postup.md`; do not configure remotes or access GitHub. Do not put secrets in tracked files. `npm run dev` should be started only when requested for verification and stopped afterward.
