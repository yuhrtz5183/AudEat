import { useState } from 'react'
import { ApiError } from '../api/client.js'
import { deleteIssuePhoto, submitInspection, updateResult, uploadIssuePhoto } from '../api/inspector.js'
import Photo from '../components/Photo.jsx'

function lineError(errors, id) {
  return errors[`results.${id}`] ?? null
}

/** Marks each requirement, adds comments and photos to flagged issues, then submits the draft (US 1, US 2). */
export default function ChecklistEditor({ inspection, onSubmitted }) {
  // Only a follow-up has the ticket of the issue it re-checks.
  const isFollowUp = Boolean(inspection.followUpOfTicketId)
  const [lines, setLines] = useState(inspection.results)
  const [errors, setErrors] = useState({})
  const [photoErrors, setPhotoErrors] = useState({})
  const [uploadingId, setUploadingId] = useState(null)
  const [formError, setFormError] = useState(null)
  const [pending, setPending] = useState(false)
  const [saving, setSaving] = useState(false)
  const markedCount = lines.filter((line) => line.compliant === true || line.compliant === false).length
  const compliantCount = lines.filter((line) => line.compliant === true).length
  const flaggedCount = lines.filter((line) => line.compliant === false).length
  const progressPercent = lines.length > 0 ? Math.round((markedCount / lines.length) * 100) : 0

  function replace(saved) {
    setLines((current) => current.map((line) => (line.id === saved.id ? { ...line, ...saved } : line)))
    setErrors((current) => {
      const next = { ...current }
      delete next[`results.${saved.id}`]
      return next
    })
  }

  async function persist(line, compliant, comment) {
    setSaving(true)
    try {
      const saved = await updateResult(line.id, {
        compliant,
        comment: comment?.trim() ? comment.trim() : null,
      })
      replace(saved)
      return saved
    } finally {
      setSaving(false)
    }
  }

  async function choose(line, compliant) {
    setLines((current) => current.map((item) => (item.id === line.id ? { ...item, compliant } : item)))
    setFormError(null)
    try {
      await persist(line, compliant, line.comment)
    } catch (error) {
      setFormError(error instanceof ApiError && error.body?.message ? error.body.message : "Couldn't save that line. Please try again.")
    }
  }

  function editComment(line, comment) {
    setLines((current) => current.map((item) => (item.id === line.id ? { ...item, comment } : item)))
  }

  async function onCommentBlur(line) {
    if (line.compliant === null || line.compliant === undefined) return
    try {
      await persist(line, line.compliant, line.comment)
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.body?.message
          ? error.body.message
          : "Couldn't save comment. Please try again.",
      )
    }
  }

  async function onUploadPhoto(line, event) {
    const file = event.target.files?.[0]
    if (!file) return
    event.target.value = ''
    setPhotoErrors((current) => ({ ...current, [line.id]: null }))
    setUploadingId(line.id)
    try {
      const res = await uploadIssuePhoto(line.id, file)
      setLines((current) =>
        current.map((item) =>
          item.id === line.id
            ? { ...item, photoIds: [...(item.photoIds ?? []), res.id] }
            : item,
        ),
      )
    } catch (error) {
      const msg =
        error instanceof ApiError && error.body?.errors?.file
          ? error.body.errors.file
          : error instanceof ApiError && error.body?.message
            ? error.body.message
            : "Couldn't upload photo. Please try again."
      setPhotoErrors((current) => ({ ...current, [line.id]: msg }))
    } finally {
      setUploadingId(null)
    }
  }

  async function onDeletePhoto(line, photoId) {
    setPhotoErrors((current) => ({ ...current, [line.id]: null }))
    try {
      await deleteIssuePhoto(line.id, photoId)
      setLines((current) =>
        current.map((item) =>
          item.id === line.id
            ? { ...item, photoIds: item.photoIds.filter((id) => id !== photoId) }
            : item,
        ),
      )
    } catch (error) {
      const msg =
        error instanceof ApiError && error.body?.message
          ? error.body.message
          : "Couldn't delete photo. Please try again."
      setPhotoErrors((current) => ({ ...current, [line.id]: msg }))
    }
  }

  async function resetDraft() {
    if (pending || saving) return
    const dirty = lines.filter(
      (line) =>
        line.compliant === true ||
        line.compliant === false ||
        Boolean(line.comment) ||
        (line.photoIds?.length ?? 0) > 0,
    )
    if (dirty.length === 0) return
    setSaving(true)
    setFormError(null)
    setErrors({})
    setPhotoErrors({})
    try {
      for (const line of dirty) {
        for (const photoId of line.photoIds ?? []) {
          await deleteIssuePhoto(line.id, photoId)
        }
        await updateResult(line.id, { compliant: null, comment: null })
      }
      setLines((current) =>
        current.map((item) => ({
          ...item,
          compliant: null,
          comment: null,
          photoIds: [],
        })),
      )
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.body?.message
          ? error.body.message
          : "Couldn't reset the draft. Please try again.",
      )
    } finally {
      setSaving(false)
    }
  }

  async function onSubmit(event) {
    event.preventDefault()
    if (pending) return
    const unmarked = lines.filter((line) => line.compliant !== true && line.compliant !== false)
    if (unmarked.length > 0) {
      setErrors(Object.fromEntries(unmarked.map((line) => [`results.${line.id}`, 'Mark this requirement.'])))
      const first = document.getElementById(`mark-${unmarked[0].id}-compliant`)
      first?.focus()
      return
    }
    setPending(true)
    setFormError(null)
    try {
      for (const line of lines) {
        await persist(line, line.compliant, line.comment)
      }
      onSubmitted(await submitInspection(inspection.id))
    } catch (error) {
      const fields = error instanceof ApiError && error.status === 400 ? error.body?.errors : null
      if (fields?.comment) setFormError(fields.comment)
      else if (fields) setErrors(fields)
      else setFormError(error instanceof ApiError && error.body?.message ? error.body.message : "Couldn't submit the inspection. Please try again.")
      setPending(false)
    }
  }

  return (
    <form className="checklist-editor" onSubmit={onSubmit} noValidate>
      {isFollowUp ? (
        <div className="follow-up-checklist-intro">
          <span className="review-step">Follow-up inspection</span>
          <h2>Check the flagged issue</h2>
          <p>Mark whether the original issue has been fixed. Add a note or photo if it is still flagged.</p>
        </div>
      ) : null}
      <div className="checklist-progress" aria-live="polite">
        <div className="checklist-progress-row">
          <span>
            {inspection.storeName ? (
              <>
                <strong>{inspection.storeName}</strong> ·{' '}
              </>
            ) : null}
            <strong>{markedCount}</strong> of {lines.length} {isFollowUp ? 'checks complete' : 'requirements marked'}
          </span>
          <div className="checklist-progress-actions">
            {saving ? <span className="checklist-saving">Saving…</span> : null}
          </div>
        </div>
        <div className="checklist-progress-track" aria-hidden="true">
          <div className="checklist-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>
      <ul className="ticket-list" aria-label="Checklist">
        {lines.map((line, index) => {
          const message = lineError(errors, line.id)
          const cardClass =
            line.compliant === false
              ? 'ticket-card checklist-card-flagged'
              : line.compliant === true
                ? 'ticket-card checklist-card-compliant'
                : 'ticket-card'
          return (
            <li key={line.id} className={cardClass}>
              <fieldset aria-labelledby={`requirement-${line.id}`}>
                <div className="checklist-item-row">
                  <legend id={`requirement-${line.id}`} className="ticket-issue">
                    {index + 1}. {line.requirement}
                  </legend>
                  <div className="mark-grid">
                    <label className="mark-card mark-card-compliant">
                      <input
                        id={`mark-${line.id}-compliant`}
                        type="radio"
                        name={`mark-${line.id}`}
                        checked={line.compliant === true}
                        onChange={() => choose(line, true)}
                      />
                      <span>Compliant</span>
                    </label>
                    <label className="mark-card mark-card-flagged">
                      <input
                        type="radio"
                        name={`mark-${line.id}`}
                        checked={line.compliant === false}
                        onChange={() => choose(line, false)}
                      />
                      <span>Flagged</span>
                    </label>
                  </div>
                </div>
                {line.compliant === false || line.comment != null || isFollowUp ? (
                  <div className="checklist-flagged-body">
                    <div className={errors.comment ? 'field invalid checklist-note' : 'field checklist-note'}>
                      <label htmlFor={`comment-${line.id}`}>Comment</label>
                      <textarea
                        id={`comment-${line.id}`}
                        rows={2}
                        placeholder="Describe what you observed…"
                        value={line.comment ?? ''}
                        onChange={(event) => editComment(line, event.target.value)}
                        onBlur={() => onCommentBlur(line)}
                      />
                    </div>
                    {line.compliant === false ? (
                      <div className="field photo-upload checklist-photo">
                        <span className="field-label">
                          Evidence photos ({line.photoIds?.length ?? 0}/5)
                        </span>
                        <div className="checklist-photo-strip">
                          {line.photoIds && line.photoIds.length > 0 ? (
                            <ul className="photo-list checklist-photo-list" aria-label="Evidence photos">
                              {line.photoIds.map((id) => (
                                <li key={id}>
                                  <Photo id={id} alt="Issue photo" onDelete={() => onDeletePhoto(line, id)} />
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {(line.photoIds?.length ?? 0) < 5 ? (
                            <label
                              htmlFor={`photo-${line.id}`}
                              className={[
                                'photo-add-tile',
                                (line.photoIds?.length ?? 0) === 0 ? 'photo-add-tile-empty' : '',
                                uploadingId === line.id ? 'disabled' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                            >
                              {(line.photoIds?.length ?? 0) > 0 ? 'Add photo' : 'Add a photo'}
                            </label>
                          ) : null}
                          <input
                            id={`photo-${line.id}`}
                            className="sr-only"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={uploadingId === line.id || (line.photoIds?.length ?? 0) >= 5}
                            onChange={(event) => onUploadPhoto(line, event)}
                          />
                        </div>
                        {uploadingId === line.id ? <p className="lede">Uploading photo…</p> : null}
                        {photoErrors[line.id] ? <p className="error">{photoErrors[line.id]}</p> : null}
                        {(line.photoIds?.length ?? 0) >= 5 ? <p className="lede">Maximum 5 photos reached.</p> : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {message ? <p className="error">{message}</p> : null}
              </fieldset>
            </li>
          )
        })}
      </ul>
      {formError ? <p className="alert" role="alert">{formError}</p> : null}
      <div className="checklist-footer-card">
        {markedCount > 0 ? (
          <div className="checklist-summary-pills">
            <span className="badge badge-compliant">{compliantCount} compliant</span>
            <span className={flaggedCount > 0 ? 'badge badge-flagged' : 'badge'}>
              {flaggedCount} flagged
            </span>
          </div>
        ) : (
          <span className="lede">{isFollowUp ? 'Mark every check to complete the follow-up.' : 'Mark every requirement to submit.'}</span>
        )}
        <div className="checklist-footer-actions">
          {markedCount > 0 ? (
            <button
              type="button"
              className="text-button reset-draft-btn"
              disabled={pending || saving}
              // Keep focus in the comment: leaving it starts a save that would disable this button.
              onMouseDown={(event) => event.preventDefault()}
              onClick={resetDraft}
            >
              Reset draft
            </button>
          ) : null}
          <button type="submit" className="submit" disabled={pending}>
            {pending ? 'Submitting…' : isFollowUp ? 'Complete follow-up inspection' : 'Submit inspection'}
          </button>
        </div>
      </div>
    </form>
  )
}
