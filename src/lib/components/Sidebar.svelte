<script lang="ts">
  import { resolve } from '$app/paths'
  import {
    RiArticleLine,
    RiBuilding2Line,
    RiCalendar2Line,
    RiChatQuoteLine,
    RiCloseLine,
    RiContactsBook2Line,
    RiFileList2Line,
    RiFilePdf2Line,
    RiFileTextLine,
    RiFolder3Line,
    RiGraduationCapLine,
    RiHandHeartLine,
    RiInformationLine,
    RiLogoutBoxRLine,
    RiNewspaperLine,
    RiUser3Line,
  } from 'svelte-remixicon'
  import { user } from '$lib/stores/auth'
  import Button from './Button.svelte'
  import Logo from './Logo.svelte'
  import SidebarNavItem from './SidebarNavItem.svelte'

  let {
    is_open,
    is_inert,
    is_logging_out,
    onclose,
    onlogout,
    close_button = $bindable(null),
  }: {
    // Whether the sidebar is slid in on screens narrower than lg; from lg it is always shown.
    is_open: boolean
    // True while it is closed off screen, so its links are out of the focus order.
    is_inert: boolean
    is_logging_out: boolean
    onclose: () => void
    onlogout: () => void
    // The close button shown below lg, which takes the focus when the sidebar opens.
    close_button?: HTMLButtonElement | null
  } = $props()
</script>

<aside
  id="admin-sidebar"
  inert={is_inert}
  class={[
    'fixed inset-y-0 left-0 z-30 flex h-dvh w-72 flex-col border-t-4 border-r border-admin-surface-border border-t-admin-surface-accent bg-admin-surface transition-transform duration-200 lg:sticky lg:top-0 lg:w-auto lg:translate-x-0',
    is_open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
  ]}
  aria-label="Administrace Persefony"
>
  <div class="mx-5 flex min-h-20 items-center justify-between gap-3">
    <a
      href={resolve('/articles')}
      class="flex items-center rounded-md text-xl leading-7 font-semibold text-admin-canvas-fg hover:text-admin-accent"
    >
      <Logo />
      <span class="sr-only">Administrace Persefony</span>
    </a>
    <button
      bind:this={close_button}
      type="button"
      class="-me-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-admin-canvas-fg hover:bg-admin-surface-hover lg:hidden"
      aria-label="Zavřít navigaci"
      onclick={onclose}
    >
      <RiCloseLine class="size-5" aria-hidden="true" />
    </button>
  </div>

  <nav class="min-h-0 flex-1 overflow-y-auto px-4 py-3" aria-label="Hlavní navigace">
    <ul class="grid gap-1">
      <li>
        <SidebarNavItem href="/articles">
          <RiArticleLine class="size-5 shrink-0" aria-hidden="true" />
          Články
        </SidebarNavItem>
      </li>
      <li>
        <SidebarNavItem href="/media">
          <RiNewspaperLine class="size-5 shrink-0" aria-hidden="true" />
          Mediální výstupy
        </SidebarNavItem>
      </li>
      <li>
        <SidebarNavItem href="/services">
          <RiHandHeartLine class="size-5 shrink-0" aria-hidden="true" />
          Služby
        </SidebarNavItem>
      </li>
      <li>
        <SidebarNavItem href="/about">
          <RiInformationLine class="size-5 shrink-0" aria-hidden="true" />
          Kdo jsme
        </SidebarNavItem>
      </li>
      <li>
        <SidebarNavItem href="/contacts">
          <RiContactsBook2Line class="size-5 shrink-0" aria-hidden="true" />
          Kontakty
        </SidebarNavItem>
      </li>
      <li>
        <SidebarNavItem href="/annual-reports">
          <RiFilePdf2Line class="size-5 shrink-0" aria-hidden="true" />
          Výroční zprávy
        </SidebarNavItem>
      </li>
      <li>
        <SidebarNavItem href="/documents">
          <RiFileTextLine class="size-5 shrink-0" aria-hidden="true" />
          Stránky a dokumenty
        </SidebarNavItem>
      </li>
      <!--
        Labelled groups of related screens. A heading is plain text, not a link: there is no page for
        the whole section. They stay below the single items, which would otherwise read as a part of
        the group above them.
      -->
      <li class="mt-3 grid gap-1">
        <p
          id="sidebar-education-heading"
          class="px-3 pb-1 text-sm leading-5 font-semibold text-admin-canvas-muted"
        >
          Vzdělávání
        </p>
        <ul class="grid gap-1" aria-labelledby="sidebar-education-heading">
          <li>
            <SidebarNavItem href="/courses">
              <RiGraduationCapLine class="size-5 shrink-0" aria-hidden="true" />
              Kurzy
            </SidebarNavItem>
          </li>
          <li>
            <SidebarNavItem href="/education">
              <RiFileList2Line class="size-5 shrink-0" aria-hidden="true" />
              Texty stránky
            </SidebarNavItem>
          </li>
          <li>
            <SidebarNavItem href="/feedbacks">
              <RiChatQuoteLine class="size-5 shrink-0" aria-hidden="true" />
              Zpětné vazby
            </SidebarNavItem>
          </li>
        </ul>
      </li>
      <li class="mt-3 grid gap-1">
        <p
          id="sidebar-support-heading"
          class="px-3 pb-1 text-sm leading-5 font-semibold text-admin-canvas-muted"
        >
          Podporují nás
        </p>
        <ul class="grid gap-1" aria-labelledby="sidebar-support-heading">
          <li>
            <SidebarNavItem href="/support-years">
              <RiCalendar2Line class="size-5 shrink-0" aria-hidden="true" />
              Roky podpory
            </SidebarNavItem>
          </li>
          <li>
            <SidebarNavItem href="/projects">
              <RiFolder3Line class="size-5 shrink-0" aria-hidden="true" />
              Projekty
            </SidebarNavItem>
          </li>
          <li>
            <SidebarNavItem href="/funders">
              <RiBuilding2Line class="size-5 shrink-0" aria-hidden="true" />
              Poskytovatelé
            </SidebarNavItem>
          </li>
        </ul>
      </li>
      <li class="mt-3">
        <SidebarNavItem href="/profile">
          <RiUser3Line class="size-5 shrink-0" aria-hidden="true" />
          Profil
        </SidebarNavItem>
      </li>
    </ul>
  </nav>

  <div class="grid gap-3 border-t border-admin-surface-border p-4">
    <div class="flex min-w-0 items-center gap-3">
      <span
        class="flex size-10 shrink-0 items-center justify-center rounded-full bg-admin-surface-hover text-admin-canvas-fg"
      >
        <RiUser3Line class="size-5" aria-hidden="true" />
      </span>
      <p class="grid min-w-0 text-sm leading-5">
        <span class="truncate font-semibold">{$user?.full_name}</span>
        <span class="truncate text-admin-canvas-muted">{$user?.email}</span>
      </p>
    </div>
    <Button
      variant="ghost"
      class="w-full justify-start"
      onclick={onlogout}
      aria-busy={is_logging_out}
    >
      <span aria-hidden="true"><RiLogoutBoxRLine class="size-5" /></span>
      Odhlásit se
    </Button>
  </div>
</aside>
