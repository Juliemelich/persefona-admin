import { expect, test } from '@playwright/test'

test('redirects an unauthenticated visitor to the login page', async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Přihlášení do administrace')
  await expect(page.getByLabel('E-mail')).toBeVisible()
  await expect(page.getByLabel('Heslo', { exact: true })).toBeVisible()
})

test('stops after one failed refresh and resumes work after signing in again', async ({
  context,
  page,
}) => {
  const cookie_origin = 'https://localhost:39187'
  const requests: string[] = []
  const staff = { id: 1, email: 'editor@example.test', full_name: 'Test Editor' }
  const headers = {
    'access-control-allow-origin': 'http://localhost:4173',
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, x-requested-with',
    'access-control-allow-methods': 'GET, POST',
  }
  await context.addCookies([
    {
      name: '__Host-persefona_access',
      value: 'rejected-access',
      url: `${cookie_origin}/`,
      secure: true,
      httpOnly: true,
    },
    {
      name: '__Secure-persefona_refresh',
      value: 'rejected-refresh',
      url: `${cookie_origin}/v1/auth/staff/refresh`,
      secure: true,
      httpOnly: true,
    },
  ])
  await page.route('**/v1/auth/staff/**', async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }
    const endpoint = new URL(request.url()).pathname.split('/').at(-1)!
    requests.push(`${request.method()} ${endpoint}`)
    if (endpoint === 'login' && request.method() === 'POST') {
      expect(request.postDataJSON()).toEqual({ email: staff.email, password: 'Test passphrase' })
      await route.fulfill({
        status: 200,
        headers: {
          ...headers,
          'set-cookie':
            '__Host-persefona_access=fresh-access; Path=/; Secure; HttpOnly; SameSite=Lax',
        },
        json: { data: { staff } },
      })
      return
    }
    const cookie = (await request.allHeaders()).cookie
    if (endpoint === 'userinfo' && cookie?.includes('__Host-persefona_access=fresh-access')) {
      await route.fulfill({ status: 200, headers, json: { data: staff } })
      return
    }
    expect(cookie).toContain(endpoint === 'refresh' ? 'rejected-refresh' : 'rejected-access')
    await route.fulfill({ status: 401, headers, json: { message: 'Unauthorized' } })
  })
  await page.route('**/v1/admin/articles?*', async (route) => {
    expect((await route.request().allHeaders()).cookie).toContain(
      '__Host-persefona_access=fresh-access'
    )
    requests.push('GET articles')
    await route.fulfill({ status: 200, headers, json: { data: [] } })
  })

  await page.goto('http://localhost:4173/articles')
  await expect.poll(() => requests.length).toBeGreaterThanOrEqual(2)
  await expect(page).toHaveURL(/\/login$/, { timeout: 3000 })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Přihlášení do administrace')
  expect(requests).toEqual(['GET userinfo', 'POST refresh'])

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Přihlášení do administrace')
  expect(requests).toEqual(['GET userinfo', 'POST refresh'])

  await page.getByLabel('E-mail').fill(staff.email)
  await page.getByLabel('Heslo', { exact: true }).fill('Test passphrase')
  await page.getByRole('button', { name: 'Přihlásit se' }).click()
  await expect(page.getByRole('heading', { name: 'Administrace', exact: true })).toBeVisible()
  expect(requests.slice(0, 4)).toEqual([
    'GET userinfo',
    'POST refresh',
    'POST login',
    'GET userinfo',
  ])

  await page
    .getByRole('navigation', { name: 'Hlavní navigace' })
    .getByRole('link', { name: 'Články' })
    .click()
  await expect(page.getByRole('table')).toHaveCount(2)
  await page.reload()
  await expect(page.getByRole('table')).toHaveCount(2)
  expect(requests.filter((request) => request === 'GET articles')).toHaveLength(4)
  expect(requests.filter((request) => request === 'POST refresh')).toHaveLength(1)
})
