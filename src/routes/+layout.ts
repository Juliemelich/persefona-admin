import { redirect } from '@sveltejs/kit'
import { resolve } from '$app/paths'
import { load_session } from '$lib/session'
import type { LayoutLoad } from './$types'

export const ssr = false

export const load: LayoutLoad = async ({ url }) => {
  const is_login_page = url.pathname === resolve('/login')
  const staff = await load_session()

  if (!staff && !is_login_page) {
    redirect(302, resolve('/login'))
  }

  if (staff && is_login_page) {
    redirect(302, resolve('/'))
  }
}
