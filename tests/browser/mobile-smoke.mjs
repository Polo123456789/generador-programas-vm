// Run against `bun run dev` or a generated preview; see README.md in this folder.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fixture } from './fixture.mjs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.VM_URL || 'http://localhost:3000/generador-programas-vm/'
const output = process.env.VM_ARTIFACTS || '/tmp/vm-mobile-results'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
const errors = []
const results = []
async function open(width, storage = fixture.storage, url = base, height = 800) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 640, isMobile: width < 640 })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript((data) => {
    for (const [key, value] of Object.entries(data))
      localStorage.setItem(key, JSON.stringify(value))
  }, storage)
  await page.goto(url)
  await page.locator('table').first().waitFor()
  return page
}
const control = (page, key) => page.locator(`[id="assignment-${key}"]`)
async function selected(page, name) {
  assert.equal(
    await page.getByRole('tab', { name, exact: true }).getAttribute('aria-selected'),
    'true',
  )
}
async function closeHistory(page, trigger, keyboard = false) {
  if (keyboard) await page.keyboard.press('Escape')
  else await page.getByRole('button', { name: '‹ Volver a candidatos', exact: true }).tap()
  await page.getByRole('button', { name: '‹ Volver a candidatos', exact: true }).waitFor({ state: 'hidden' })
  assert(await trigger.evaluate((element) => element === document.activeElement))
  assert.equal(await page.locator('[role="dialog"]').count(), 1)
}
async function assertDialogFits(page) {
  const panel = page.getByRole('dialog')
  const viewport = page.viewportSize()
  const rect = await panel.boundingBox()
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden')
  assert(rect.x >= 0 && rect.x + rect.width <= viewport.width + 1)
  assert(rect.y >= 0 && rect.y + rect.height <= viewport.height + 1)
  assert(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth), 'Dialog must not overflow horizontally')
  if (viewport.width < 640) {
    const visual = await page.evaluate(() => ({ width: visualViewport.width, height: visualViewport.height }))
    assert(Math.abs(rect.width - visual.width) <= 1, 'Mobile panel must use the visual viewport width')
    assert(Math.abs(rect.height - visual.height) <= 1, 'Mobile panel must fill the screen height')
  }
  const scrollArea = panel.locator('ul:visible, div.overscroll-contain:visible')
  assert.equal(await scrollArea.count(), 1)
  assert(await scrollArea.evaluate(el => el.clientHeight >= 48), 'List needs visible space to scroll')
  for (const button of await panel.locator('button:visible').all()) {
    assert(await button.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'Button text must fit')
  }
  for (const name of ['Cerrar selector', '‹ Volver a candidatos', 'Cancelar', 'Volver', 'Quitar asignación']) {
    const button = panel.getByRole('button', { name, exact: true })
    if (!await button.count()) continue
    const bounds = await button.boundingBox()
    assert(bounds.x >= rect.x && bounds.x + bounds.width <= rect.x + rect.width + 1)
    assert(bounds.y >= rect.y && bounds.y + bounds.height <= rect.y + rect.height + 1)
    assert(await button.evaluate(el => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }), `${name} must be visible and receive input`)
  }
}
try {
  for (const width of [320, 360, 390, 425, 430]) {
    const page = await open(width)
    const table = page.locator('.weekly-program').first()
    const bounds = await table.boundingBox()
    assert(bounds.x >= 0 && bounds.x + bounds.width <= width)
    for (const element of await page
      .locator('.weekly-program .assignment-control > button')
      .all()) {
      const rect = await element.boundingBox()
      assert(rect.width >= bounds.width - 1 && rect.height >= 44)
      assert(await element.evaluate((el) => el.scrollWidth <= el.clientWidth))
    }
    const pair = control(page, '0:school:0')
    assert.match(await pair.innerText(), /Ana María.*\nBeatriz Isabel/s)
    const title = table.getByRole('button', { name: 'Ver historial: Tesoros de la Biblia', exact: true })
    const titleBounds = await title.boundingBox()
    const assignBounds = await control(page, '0:treasures').boundingBox()
    assert(titleBounds.y + titleBounds.height <= assignBounds.y)
    const review = page.getByRole('button', { name: /Revisiones sugeridas/ })
    assert.equal(await review.getAttribute('aria-expanded'), 'false')
    assert.equal(await page.getByRole('link', { name: /Revisar asignaciones/ }).count(), 0)
    const collapsedTop = bounds.y
    await review.focus()
    await page.keyboard.press('Enter')
    assert.equal(await review.getAttribute('aria-expanded'), 'true')
    const expandedTop = (await table.boundingBox()).y
    assert(expandedTop > collapsedTop)
    await page
      .getByRole('link', { name: /Revisar asignaciones/ })
      .first()
      .tap()
    assert(await page.locator('.assignment-highlight').count())
    assert.match(await page.evaluate(() => document.activeElement.id), /^assignment-/)
    await review.tap()
    assert.equal(await review.getAttribute('aria-expanded'), 'false')
    assert.equal(
      await table.evaluate((el) => el.getBoundingClientRect().top + scrollY),
      collapsedTop,
    )
    await page.screenshot({ path: `${output}/table-${width}.png`, fullPage: true })
    // Pending navigation still focuses the original shared control.
    await page
      .getByRole('button', { name: /Ir a la siguiente pendiente/ })
      .first()
      .tap()
    assert.equal(await page.evaluate(() => document.activeElement.id), 'assignment-0:gems')
    const warning = page.locator('.weekly-program button[aria-label^="Avisos de esta asignación"]').first()
    await warning.tap()
    await page.getByRole('dialog', { name: 'Avisos de esta asignación', exact: true }).waitFor()
    await page.screenshot({ path: `${output}/row-warning-${width}.png` })
    await page.getByRole('button', { name: 'Cerrar', exact: true }).tap()
    await pair.tap()
    assert.equal(await page.getByRole('tab').count(), 2)
    await page.getByRole('button', { name: '1 estudiante', exact: true }).tap()
    assert.equal(await page.getByRole('tab').count(), 0)
    await page.getByRole('button', { name: '2 estudiantes', exact: true }).tap()
    assert.equal(await page.getByRole('tab').count(), 2)
    await selected(page, 'Mujeres')
    await page.getByRole('tab', { name: 'Mujeres', exact: true }).focus()
    await page.keyboard.press('ArrowLeft')
    await selected(page, 'Hombres')
    await page.getByRole('tab', { name: 'Hombres', exact: true }).focus()
    await page.keyboard.press('ArrowRight')
    await selected(page, 'Mujeres')
    assert.equal(await page.getByRole('button', { name: /Elegir a Carlos/ }).count(), 0)
    const candidatesBefore = await page
      .locator('.candidate-choice:visible')
      .first()
      .getAttribute('aria-label')
    await assertDialogFits(page)
    const selectorBounds = await page.getByRole('dialog').boundingBox()
    await page.screenshot({ path: `${output}/selector-${width}.png` })
    const trigger = page.getByRole('button', { name: /Ver semana/ }).first()
    await trigger.scrollIntoViewIfNeeded()
    const underlyingScroll = await page.evaluate(() => scrollY)
    const list = page.getByRole('dialog').locator('[class*="overflow-y-auto"]').last()
    const listScroll = await list.evaluate((el) => el.scrollTop)
    await trigger.tap()
    const sheet = page.getByRole('dialog')
    await page.getByRole('button', { name: '‹ Volver a candidatos', exact: true }).waitFor()
    assert.equal(await page.locator('dialog').count(), 0)
    assert.equal(await page.getByRole('dialog').count(), 1)
    assert.equal(await page.getByRole('button', { name: /Elegir a/ }).count(), 0)
    await assertDialogFits(page)
    const sheetBounds = await sheet.boundingBox()
    assert(sheetBounds.x >= 0 && sheetBounds.x + sheetBounds.width <= width + 1)
    assert(sheetBounds.y >= 0 && sheetBounds.y + sheetBounds.height <= 801)
    assert.equal(await sheet.locator('li').count(), fixture.history.length)
    assert(await sheet.locator('ul').evaluate((el) => el.scrollHeight > el.clientHeight))
    await page.keyboard.press('Tab')
    assert(await sheet.evaluate((el) => el.contains(document.activeElement)))
    await page.screenshot({ path: `${output}/history-${width}.png` })
    await closeHistory(page, trigger, true)
    await selected(page, 'Mujeres')
    assert.equal(
      await page.locator('.candidate-choice:visible').first().getAttribute('aria-label'),
      candidatesBefore,
    )
    assert.equal(await page.evaluate(() => scrollY), underlyingScroll)
    assert.equal(await list.evaluate((el) => el.scrollTop), listScroll)
    await trigger.focus()
    await page.keyboard.press('Enter')
    await closeHistory(page, trigger)
    // Choosing is independent of history and still advances to the companion.
    await page
      .getByRole('button', { name: `Elegir a ${fixture.participants[3].name}`, exact: true })
      .tap()
    assert.match(
      await page.locator('[role=dialog]').getByRole('heading', { level: 2 }).innerText(),
      /Elige al acompañante/,
    )
    assert(await page.getByText(`Para ${fixture.participants[3].name}`, { exact: true }).isVisible())
    assert.equal(await page.getByRole('tab').count(), 0)
    await page.getByRole('button', { name: 'Volver', exact: true }).tap()
    await selected(page, 'Mujeres')
    await page
      .getByRole('button', { name: `Elegir a ${fixture.participants[3].name}`, exact: true })
      .tap()
    await page.getByRole('button', { name: 'Asignación más antigua', exact: true }).tap()
    assert.equal(await page.getByRole('button', { name: 'Asignación más antigua', exact: true }).getAttribute('aria-pressed'), 'true')
    await page.getByRole('button', { name: 'Tiempo sin participar juntos', exact: true }).tap()
    await assertDialogFits(page)
    const companionTrigger = page.getByRole('button', { name: /Ver semana/ }).first()
    await companionTrigger.tap()
    await assertDialogFits(page)
    await closeHistory(page, companionTrigger, true)
    await page
      .getByRole('button', { name: `Elegir a ${fixture.participants[4].name}`, exact: true })
      .tap()
    assert.equal(await page.locator('[role="dialog"]').count(), 0)
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden')
    assert(await pair.evaluate((el) => document.activeElement === el))
    assert.equal(await page.locator('button button').count(), 0)
    await control(page, '0:school:2').tap()
    assert.equal(await page.getByRole('tab').count(), 0)
    await page.keyboard.press('Escape')
    // Free text during a circuit visit cannot wrap into an assignment button.
    const visitStorage = structuredClone(fixture.storage)
    visitStorage['meetingProgram:v2'].weeks[0].meetingException = {
      type: 'circuitOverseerVisit',
      serviceTalkSpeaker: 'Orador ficticio',
    }
    const visit = await open(width, visitStorage)
    const speaker = visit.getByRole('textbox', { name: /Encargado del Discurso de Servicio/ })
    await speaker.fill('Otro orador ficticio')
    assert.equal(await speaker.inputValue(), 'Otro orador ficticio')
    await visit.close()
    results.push({
      width,
      tableWidth: bounds.width,
      selectorWidth: selectorBounds.width,
      layoutViewportWidth: await page.evaluate(() => innerWidth),
      visualViewportWidth: await page.evaluate(() => visualViewport.width),
      collapsedTableTop: collapsedTop,
      expandedTableTop: expandedTop,
      documentWidthWithWarnings: await page.evaluate(() => document.documentElement.scrollWidth),
    })
    await page.close()
  }
  // Short screens and unbroken names/titles must keep navigation reachable.
  const longContent = structuredClone(fixture.storage)
  longContent['participants:v2'].forEach(p => { p.name += ' Apellido'.repeat(8) + 'SinEspacios'.repeat(12) })
  longContent['assignmentHistory:v2'].forEach(a => { a.assignmentTitle += 'TituloSinEspacios'.repeat(15) })
  for (const [width, height] of [[320, 568], [390, 640], [640, 360]]) {
    const page = await open(width, longContent, base, height)
    // Extreme warning text also overflows the underlying page; exercise keyboard entry here.
    await control(page, '0:school:0').focus()
    await page.keyboard.press('Enter')
    if (width < 640) await page.getByRole('tab', { name: 'Mujeres', exact: true }).tap()
    await assertDialogFits(page)
    if (width < 640) {
      const trigger = page.getByRole('button', { name: /Ver semana/ }).last()
      await trigger.scrollIntoViewIfNeeded()
      const candidates = page.getByRole('dialog').locator('div.overscroll-contain')
      const savedScroll = await candidates.evaluate(el => el.scrollTop)
      assert(savedScroll > 0, 'Exercise returning to a scrolled candidate list')
      await trigger.tap()
      const list = page.getByRole('dialog').locator('ul')
      await list.waitFor()
      await assertDialogFits(page)
      await list.evaluate(el => { el.scrollTop = el.scrollHeight })
      await page.screenshot({ path: `${output}/history-${width}x${height}-long.png` })
      await closeHistory(page, trigger)
      assert.equal(await candidates.evaluate(el => el.scrollTop), savedScroll)
      await assertDialogFits(page)
    }
    await page.getByRole('button', { name: /Elegir a/ }).first().click()
    await assertDialogFits(page)
    await page.getByRole('button', { name: 'Cerrar selector', exact: true }).click()
    assert.equal(await page.getByRole('dialog').count(), 0)
    await page.close()
  }
  // Empty group retains both tabs; it never borrows the other group's candidates.
  const emptyGroup = structuredClone(fixture.storage)
  emptyGroup['participants:v2'] = fixture.participants.filter((p) => p.gender === 'M')
  const empty = await open(360, emptyGroup)
  await control(empty, '0:school:0').tap()
  await empty.getByRole('tab', { name: 'Mujeres', exact: true }).tap()
  assert(await empty.getByText('No hay estudiantes disponibles', { exact: true }).isVisible())
  await empty.close()
  // Zero warnings leaves no disclosure/header, as before.
  const clean = structuredClone(fixture.storage)
  for (const week of clean['meetingProgram:v2'].weeks) {
    for (const key of ['presidentId', 'bookConductorId', 'bookReaderId', 'finalPrayerId'])
      week[key] = null
    for (const key of ['treasures', 'gems', 'reading']) week[key].participantId = null
    week.livingSpeeches.forEach((a) => (a.participantId = null))
    week.school.forEach((a) => {
      a.conductorId = null
      if ('studentId' in a) a.studentId = null
    })
  }
  for (const width of [320, 360, 390]) {
    const page = await open(width, clean)
    assert.equal(await page.locator('.sanity-alerts').count(), 0)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    await page.close()
  }
  const desktop = await open(1280)
  assert.equal(await desktop.getByRole('button', { name: /Revisiones sugeridas/ }).count(), 0)
  assert(
    await desktop
      .getByRole('link', { name: /Revisar asignaciones/ })
      .first()
      .isVisible(),
  )
  assert.equal(
    await desktop
      .locator('.weekly-program')
      .first()
      .evaluate((el) => getComputedStyle(el).display),
    'table',
  )
  await desktop.screenshot({ path: `${output}/desktop.png`, fullPage: true })
  await control(desktop, '0:school:0').click()
  assert.equal(await desktop.getByRole('tab').count(), 0)
  assert(await desktop.getByRole('heading', { name: 'Hombres', exact: true }).isVisible())
  assert(await desktop.getByRole('heading', { name: 'Mujeres', exact: true }).isVisible())
  const date = desktop
    .locator('[class*="cursor-help"]')
    .filter({ hasText: 'Última participación' })
    .first()
  await date.hover()
  await desktop.getByRole('tooltip').waitFor()
  await desktop.screenshot({ path: `${output}/desktop-history.png` })
  await date.click()
  assert.match(
    await desktop.locator('[role=dialog]').getByRole('heading', { level: 2 }).innerText(),
    /acompañará/,
  )
  await desktop.keyboard.press('Escape')
  await desktop.emulateMedia({ media: 'print' })
  const printState = await desktop
    .locator('.weekly-program')
    .first()
    .evaluate((el) => ({
      display: getComputedStyle(el).display,
      text: el.innerText,
      cells: [...el.querySelectorAll('td')].map((td) => {
        const r = td.getBoundingClientRect()
        return [r.x + scrollX, r.y + scrollY, r.width, r.height]
      }),
    }))
  assert.equal(printState.display, 'table')
  assert(!/Cambiar|Elegir|Sin asignar/.test(printState.text))
  await desktop.pdf({ path: `${output}/print.pdf`, format: 'Letter', printBackground: true })
  if (process.env.VM_BASELINE_URL) {
    const before = await open(1280, fixture.storage, process.env.VM_BASELINE_URL)
    await before.emulateMedia({ media: 'print' })
    const baselinePrint = await before
      .locator('table')
      .first()
      .evaluate((el) => ({
        display: getComputedStyle(el).display,
        text: el.innerText,
        cells: [...el.querySelectorAll('td')].map((td) => {
          const r = td.getBoundingClientRect()
          return [r.x + scrollX, r.y + scrollY, r.width, r.height]
        }),
      }))
    assert.deepEqual(printState, baselinePrint)
    await before.pdf({
      path: `${output}/print-baseline.pdf`,
      format: 'Letter',
      printBackground: true,
    })
    await before.close()
  }
  await desktop.close()
  assert.deepEqual(errors, [])
  await writeFile(
    `${output}/results.json`,
    JSON.stringify(
      { results, pageErrors: errors, printBaselineCompared: Boolean(process.env.VM_BASELINE_URL) },
      null,
      2,
    ),
  )
  console.log(JSON.stringify(results, null, 2))
  console.log(
    'PASS: mobile, disclosure, history, keyboard, touch, desktop, print; artifacts:',
    output,
  )
} finally {
  await browser.close()
}
