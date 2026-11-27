import { expect, test } from '@playwright/test'

test('redirects an unauthenticated visitor to the login page', async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Přihlášení do administrace')
  await expect(page.getByLabel('E-mail')).toBeVisible()
  await expect(page.getByLabel('Heslo', { exact: true })).toBeVisible()
})
