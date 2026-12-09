import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PNG_1x1 } from '../../mock/seed.js'
import { renderApp, signInAs, stubApi } from '../test/renderApp.jsx'

const COLD = /Cold food is held/

function startHarbor() {
  const api = stubApi()
  signInAs('inspector')
  const view = renderApp('/stores/2')
  return { ...view, fetch: api.fetch }
}

async function openDraft(user) {
  await user.click(await screen.findByRole('link', { name: 'Start an inspection' }))
  await screen.findByRole('heading', { level: 2, name: COLD })
}

async function completeAllCheckpoints(user, result = 'Pass') {
  const checkpoints = screen.getByRole('complementary', { name: 'Inspection checkpoints' })
  for (const checkpoint of Array.from(checkpoints.querySelectorAll('button'))) {
    await user.click(checkpoint)
    await user.click(screen.getByRole('radio', { name: new RegExp(result) }))
  }
  await user.click(screen.getByRole('button', { name: 'Submit inspection' }))
}

describe('US 1 Create an inspection', () => {
  it('starting again resumes the same draft, including a mark already made', async () => {
    const { user, fetch } = startHarbor()
    await openDraft(user)

    await user.click(screen.getByRole('radio', { name: /Violation/ }))
    await waitFor(() => expect(fetch.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true))

    await user.click(screen.getByRole('link', { name: 'Back to store' }))
    await openDraft(user)
    expect(screen.getByRole('radio', { name: /Violation/ })).toBeChecked()
    expect(fetch.mock.calls.filter(([url, init]) => (
      new URL(url, 'http://localhost').pathname.endsWith('/inspections') && (init?.method ?? 'GET') === 'POST'
    ))).toHaveLength(2)
  })

  it('requires every checkpoint to be marked before the inspection can be submitted', async () => {
    const { user } = startHarbor()
    await openDraft(user)

    const checkpoints = screen.getByRole('complementary', { name: 'Inspection checkpoints' })
    await user.click(checkpoints.querySelectorAll('button')[7])
    await user.click(screen.getByRole('button', { name: 'Submit inspection' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Mark this requirement.')
    expect(screen.getByRole('button', { name: 'Submit inspection' })).toBeInTheDocument()
  })

  it('submits when every checkpoint is marked compliant', async () => {
    const { user } = startHarbor()
    await openDraft(user)

    await completeAllCheckpoints(user)
    expect(await screen.findByRole('status')).toHaveTextContent('Inspection submitted.')
    expect(screen.queryByRole('button', { name: 'Submit inspection' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Back to Inspection History' }))
    expect(await screen.findByRole('link', { name: /No violations/ })).toBeInTheDocument()
  })

  it('saves violation notes and restores them when the draft is reopened', async () => {
    const { user, fetch } = startHarbor()
    await openDraft(user)

    await user.click(screen.getByRole('radio', { name: /Violation/ }))
    const comment = screen.getByLabelText('Inspector notes')
    await user.type(comment, 'Walk-in cooler read 48°F.')
    await user.tab()
    await waitFor(() => expect(fetch.mock.calls.some(([, init]) => (
      init?.method === 'PUT' && init?.body?.includes('Walk-in cooler read 48°F.')
    ))).toBe(true))

    await user.click(screen.getByRole('link', { name: 'Back to store' }))
    await openDraft(user)
    expect(screen.getByRole('radio', { name: /Violation/ })).toBeChecked()
    expect(screen.getByLabelText('Inspector notes')).toHaveValue('Walk-in cooler read 48°F.')
  })

  it('uploads, previews, and deletes evidence photos on a violation', async () => {
    const { user } = startHarbor()
    await openDraft(user)

    await user.click(screen.getByRole('radio', { name: /Violation/ }))
    await user.upload(screen.getByLabelText('Add photo'), new File([PNG_1x1], 'cooler.png', { type: 'image/png' }))

    expect(await screen.findByLabelText('Evidence photos')).toBeInTheDocument()
    expect(screen.getByAltText('Issue photo')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /View full photo/ }))
    expect(await screen.findByRole('dialog', { name: 'Issue photo' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close photo preview' }))
    expect(screen.queryByRole('dialog', { name: 'Issue photo' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Delete Issue photo/ }))
    await waitFor(() => expect(screen.queryByAltText('Issue photo')).not.toBeInTheDocument())
    expect(screen.queryByLabelText('Evidence photos')).not.toBeInTheDocument()
  })
})
