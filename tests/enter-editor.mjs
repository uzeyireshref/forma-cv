// Existing editor scenarios explicitly start from Home. On a clean profile
// the sample is opt-in. Reloads must reopen the saved document instead.
export async function enterEditor(page, fresh = false) {
  if (process.argv.includes('--packaged')) {
    await page.locator('.home-shell,.workspace').first().waitFor()
    if (await page.locator('.workspace').count()) return
  }
  await page.locator('.home-shell').waitFor()
  const active = page.locator('.home-open[data-current="true"]')
  if (fresh && !(await active.count())) {
    await page.getByRole('button', { name: 'Örnek CV aç', exact: true }).click()
  } else {
    await active.click()
  }
  await page.locator('.workspace').waitFor()
  await page.waitForFunction(() => document.querySelector('.status')?.textContent === 'Kaydedildi')
}
