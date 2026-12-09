import { expect, test } from '@playwright/test'

// Read-only on the seeded demo data (DESIGN §5), so it passes on the mock and on the dev-profile
// backend. Deadlines are relative to today, so the spec checks day counts, never dates.
const BLUE_PLATE_OWNER = { email: 'owner.blueplate@audeat.test', password: 'audeat-demo' }

const COOLER = 'Cold food is held at 41°F (5°C) or below and hot food at 135°F (57°C) or above.'
const PAPER_TOWELS = 'Handwashing sinks are accessible and stocked with soap and paper towels.'
const LABELS = 'Stored food is labeled and within its use-by date.'
const CUTTING_BOARDS = 'Food-contact surfaces and utensils are clean and sanitized.'
const RAW_MEAT = 'Raw meat is stored below and apart from ready-to-eat food.'
const PESTS = 'There is no sign of pests.'

async function openMyTickets(page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(BLUE_PLATE_OWNER.email)
  await page.getByLabel('Password', { exact: true }).fill(BLUE_PLATE_OWNER.password)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/my-store$/)
  await page.getByRole('region', { name: 'Store overview' }).getByRole('link', { name: 'View all tickets' }).click()
  await expect(page.getByRole('heading', { name: 'Remediation tickets' })).toBeVisible()
}

function ticket(page, requirement) {
  return page.getByRole('list', { name: 'All tickets' }).getByRole('listitem').filter({ hasText: requirement })
}

test('AC 4.1 + 10.1 + 10.2: an owner sees their tickets, overdue and nearest deadline first', async ({ page }) => {
  await openMyTickets(page)

  const items = page.getByRole('list', { name: 'All tickets' }).getByRole('listitem')
  await expect(items).toHaveCount(6)
  await expect(items).toContainText([COOLER, PAPER_TOWELS, LABELS, CUTTING_BOARDS, RAW_MEAT, PESTS])

  const cooler = items.first()
  await expect(cooler.getByText('Overdue', { exact: true })).toBeVisible()
  await expect(cooler.getByText('Repair the cooler and log temperatures twice daily.')).toBeVisible()
  await expect(cooler.getByRole('link', { name: 'Submit evidence' })).toBeVisible()

  const paperTowels = ticket(page, PAPER_TOWELS)
  await expect(paperTowels.getByText('Open', { exact: true })).toBeVisible()
  await expect(paperTowels.getByText(/^Due /)).toBeVisible()
  await expect(paperTowels.getByText('Overdue', { exact: true })).toHaveCount(0)

  await expect(ticket(page, LABELS).getByText('Needs action', { exact: true })).toBeVisible()
  await expect(ticket(page, CUTTING_BOARDS).getByText('Awaiting review').first()).toBeVisible()
  await expect(ticket(page, RAW_MEAT).getByText('Open', { exact: true })).toBeVisible()

  const pests = items.last()
  await expect(pests.getByText('Approved', { exact: true }).first()).toBeVisible()
  await expect(pests.getByText('Overdue', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Overdue', { exact: true })).toHaveCount(1)
})

test("AC 4.2: an owner opens a ticket and sees the issue, the inspector's comment, its photo and status", async ({ page }) => {
  await openMyTickets(page)

  await ticket(page, COOLER).getByRole('link', { name: 'Submit evidence' }).click()
  await expect(page).toHaveURL(/\/my-store\/tickets\/\d+#evidence-form-heading$/)

  const issue = page.getByRole('region', { name: 'Flagged issue' })
  await expect(issue.getByText(COOLER)).toBeVisible()
  await expect(issue.getByText('Walk-in cooler read 48°F.')).toBeVisible()
  const photo = issue.getByRole('img', { name: 'Issue photo 1' })
  await expect(photo).toBeVisible()
  await expect(photo).toHaveAttribute('src', /^blob:/)

  const remediation = page.getByRole('region', { name: 'Remediation' })
  await expect(remediation.getByText('Overdue', { exact: true })).toBeVisible()
  await expect(remediation.getByText('Open', { exact: true })).toBeVisible()
  await expect(remediation.getByText('2 days overdue')).toBeVisible()
  await expect(remediation.getByText('Repair the cooler and log temperatures twice daily.')).toBeVisible()
})

test('AC 5.1: "Resubmit evidence" opens the rejected ticket at its evidence form', async ({ page }) => {
  await openMyTickets(page)

  await ticket(page, LABELS).getByRole('link', { name: 'Submit evidence' }).click()
  await expect(page).toHaveURL(/\/my-store\/tickets\/\d+#evidence-form-heading$/)
  await expect(page.getByRole('region', { name: 'Flagged issue' }).getByText(LABELS)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Send evidence of the fix' })).toBeFocused()
})
