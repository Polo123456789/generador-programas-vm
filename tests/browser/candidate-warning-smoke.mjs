import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fixture } from './fixture.mjs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.VM_URL || 'http://localhost:3005/generador-programas-vm/'
const out = process.env.VM_ARTIFACTS || '/tmp/candidate-warning-smoke'
await mkdir(out, { recursive: true })
const storage = structuredClone(fixture.storage)
const template = storage['meetingProgram:v2'].weeks[0]
for (const field of ['presidentId', 'finalPrayerId', 'bookConductorId', 'bookReaderId']) template[field] = null
for (const field of ['treasures', 'gems', 'reading']) template[field].participantId = null
template.livingSpeeches = []
template.school = [{ title: 'Conversación ficticia', duration: 3, conductorId: null, studentId: null }]
const previous = structuredClone(template)
const current = structuredClone(template)
previous.gems.participantId = 'm1'
previous.school[0].title = 'Otra conversación anterior'
previous.school[0].conductorId = 'm1'
previous.school[0].studentId = 'm2'
current.date = '14-20 De Diciembre'
current.gems.participantId = 'm2' // Exercise replacement, not just an empty assignment.
current.presidentId = 'm3'
current.reading.participantId = 'm3'
storage['meetingProgram:v2'].weeks = [previous, current]
storage['assignmentHistory:v2'] = []
storage['participants:v2'].push({ ...fixture.participants[1], id: 'm4', name: 'Pedro Ficticio' })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] })
const results = []
const transitions = []
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 640 })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(data => { for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v)) }, storage)
    await page.goto(base)
    await page.locator('[id="assignment-1:gems"]').waitFor()
    await page.waitForTimeout(650) // Let the initial fixture/history persistence settle.
    const before = await page.evaluate(() => localStorage.getItem('meetingProgram:v2'))
    await page.locator('[id="assignment-1:gems"]').click()
    const dialog = page.locator('[role=dialog]')
    const candidate = name => dialog.getByRole('button', { name: `Elegir a ${name}`, exact: true })
    const card = name => candidate(name).locator('..')
    assert.match(await card(fixture.participants[0].name).innerText(), /Misma asignación en semanas consecutivas/)
    assert.doesNotMatch(await card(fixture.participants[1].name).innerText(), /Varias partes|Misma asignación/)
    const labels = await dialog.locator('.candidate-choice').evaluateAll(es => es.map(e => e.getAttribute('aria-label')))
    assert(labels.indexOf(`Elegir a ${fixture.participants[1].name}`) < labels.indexOf(`Elegir a ${fixture.participants[0].name}`))
    await page.screenshot({ path: `${out}/primary-${width}.png` })
    const predictedPrimary = await card(fixture.participants[0].name).locator('p').last().innerText()
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(() => localStorage.getItem('meetingProgram:v2')), before)
    await page.locator('[id="assignment-1:gems"]').click()
    await candidate(fixture.participants[0].name).click()
    await page.waitForTimeout(500)
    const primaryAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('meetingProgram:v2')))
    transitions.push({ width, kind: 'replacement', before: JSON.parse(before), after: primaryAfter, people: storage['participants:v2'], slot: '1:gems', affected: ['m1'], selected: 'm1', predicted: predictedPrimary })
    await page.reload() // Restore the independent fixture via addInitScript.
    await page.locator('[id="assignment-1:school:0"]').waitFor()
    await page.waitForTimeout(650)
    const companionBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('meetingProgram:v2')))
    await page.locator('[id="assignment-1:school:0"]').click()
    if (width < 640) await page.getByRole('tab', { name: 'Hombres', exact: true }).click()
    await candidate(fixture.participants[0].name).click()
    assert.match(await card(fixture.participants[1].name).innerText(), /Pareja repetida/)
    assert.doesNotMatch(await card('Pedro Ficticio').innerText(), /Pareja repetida|Varias partes|Misma asignación/)
    await page.screenshot({ path: `${out}/companion-${width}.png` })
    const predictedCompanion = await card(fixture.participants[1].name).locator('p').last().innerText()
    await candidate(fixture.participants[1].name).click()
    assert.equal(await page.locator('[role=dialog]').count(), 0)
    await page.waitForTimeout(500)
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('meetingProgram:v2')))
    assert.equal(saved.weeks[1].school[0].conductorId, 'm1')
    assert.equal(saved.weeks[1].school[0].studentId, 'm2')
    transitions.push({ width, kind: 'companion', before: companionBefore, after: saved, people: storage['participants:v2'], slot: '1:school:0', affected: ['m1', 'm2'], selected: 'm2', primary: 'm1', predicted: predictedCompanion })
    assert.deepEqual(errors, [])
    results.push({ width, notesMatchRealWarnings: true, unrelatedWarningIgnored: true, previewDidNotPersist: true, warnedCompanionSelectable: true, errors })
    await page.close()
  }
  await writeFile(`${out}/transitions.json`, JSON.stringify(transitions, null, 2))
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2))
  console.log(JSON.stringify(results, null, 2))
} finally { await browser.close() }
