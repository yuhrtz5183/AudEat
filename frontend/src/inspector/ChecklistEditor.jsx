import { useState } from 'react'
import { Link } from 'react-router'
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
  const [activeIndex, setActiveIndex] = useState(0)
  const markedCount = lines.filter((line) => line.compliant === true || line.compliant === false).length
  const compliantCount = lines.filter((line) => line.compliant === true).length
  const flaggedCount = lines.filter((line) => line.compliant === false).length
  const progressPercent = lines.length > 0 ? Math.round((markedCount / lines.length) * 100) : 0
  const activeLine = lines[Math.min(activeIndex, Math.max(lines.length - 1, 0))]
  const activeMessage = activeLine ? lineError(errors, activeLine.id) : null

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

  async function submitDraft() {
    if (pending) return
    const unmarked = lines.filter((line) => line.compliant !== true && line.compliant !== false)
    if (unmarked.length > 0) {
      setErrors(Object.fromEntries(unmarked.map((line) => [`results.${line.id}`, 'Mark this requirement.'])))
      setActiveIndex(lines.findIndex((line) => line.id === unmarked[0].id))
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

  async function onSubmit(event) {
    event.preventDefault()
    await submitDraft()
  }

  function continueCheckpoint() {
    if (pending || saving || !activeLine) return
    if (activeLine.compliant !== true && activeLine.compliant !== false) {
      setErrors((current) => ({ ...current, [`results.${activeLine.id}`]: 'Mark this requirement.' }))
      return
    }
    if (activeIndex === lines.length - 1) submitDraft()
    else setActiveIndex((index) => Math.min(index + 1, lines.length - 1))
  }

  return (
    <div className="inspection-session">
      <header className="inspection-session-header">
        <Link to={`/stores/${inspection.storeId}`} aria-label="Back to store">← Exit inspection</Link>
        <div><p>{isFollowUp ? 'Follow-up inspection' : 'Routine inspection'}</p><h1>{inspection.storeName}</h1></div>
        <span className={saving ? 'inspection-save-state saving' : 'inspection-save-state'}><i/>{saving ? 'Saving…' : 'Changes saved'}</span>
      </header>
      <main className="inspection-session-body">
        <aside className="inspection-stepper" aria-label="Inspection checkpoints">
          <header><span>{markedCount} of {lines.length} complete</span><strong>{progressPercent}%</strong></header>
          <div className="inspection-stepper-track"><span style={{ width: `${progressPercent}%` }}/></div>
          <ol>
            {lines.map((line, index) => {
              const complete = line.compliant === true || line.compliant === false
              const selected = activeIndex === index
              return <li key={line.id}><button type="button" className={`inspection-step${selected ? ' selected' : ''}${line.compliant === false ? ' flagged' : ''}`} aria-current={selected ? 'step' : undefined} onClick={() => setActiveIndex(index)}><span className={`inspection-step-mark${complete ? ' complete' : ''}${line.compliant === false ? ' flagged' : ''}`}>{complete ? line.compliant === false ? '!' : '✓' : index + 1}</span><span><strong>{line.requirement}</strong><small>{complete ? line.compliant === false ? 'Violation' : 'Passed' : 'Not completed'}</small></span>{errors[`results.${line.id}`] ? <i className="inspection-step-error" aria-label="Needs an answer"/> : null}</button></li>
            })}
          </ol>
        </aside>

        <form className="inspection-checkpoint" onSubmit={onSubmit} noValidate>
          {activeLine ? (
            <>
              <header className="inspection-checkpoint-heading"><span>Checkpoint {activeIndex + 1} of {lines.length}</span><h2>{activeLine.requirement}</h2><p>Review this requirement and record what you observed.</p></header>
              <fieldset className="inspection-result-fieldset" aria-labelledby={`requirement-${activeLine.id}`}>
                <legend id={`requirement-${activeLine.id}`}>Inspection result</legend>
                <div className="inspection-result-options">
                  <label className={`inspection-result-option pass${activeLine.compliant === true ? ' selected' : ''}`}>
                    <input id={`mark-${activeLine.id}-compliant`} type="radio" name={`mark-${activeLine.id}`} checked={activeLine.compliant === true} onChange={() => choose(activeLine, true)} />
                    <span className="inspection-radio-mark"/><span><strong>Pass</strong><small>Meets food safety requirements</small></span>
                  </label>
                  <label className={`inspection-result-option violation${activeLine.compliant === false ? ' selected' : ''}`}>
                    <input type="radio" name={`mark-${activeLine.id}`} checked={activeLine.compliant === false} onChange={() => choose(activeLine, false)} />
                    <span className="inspection-radio-mark"/><span><strong>Violation</strong><small>Requires corrective action</small></span>
                  </label>
                </div>
              </fieldset>
              {activeLine.compliant === false || activeLine.comment != null || isFollowUp ? (
                <div className="inspection-checkpoint-details">
                  <div className={activeMessage ? 'field invalid checklist-note' : 'field checklist-note'}>
                    <div className="inspection-notes-heading"><label htmlFor={`comment-${activeLine.id}`}>Inspector notes</label>{activeLine.compliant === false ? <span>Recommended for violations</span> : null}</div>
                    <textarea id={`comment-${activeLine.id}`} rows={4} placeholder="Describe what you observed…" value={activeLine.comment ?? ''} onChange={(event) => editComment(activeLine, event.target.value)} onBlur={() => onCommentBlur(activeLine)} />
                  </div>
                  {activeLine.compliant === false ? (
                    <div className="inspection-photo-section">
                      <div><strong>Photos</strong><small>Attach clear evidence of your observation.</small></div>
                      <div className="checklist-photo-strip">
                        {activeLine.photoIds?.length ? <ul className="photo-list checklist-photo-list" aria-label="Evidence photos">{activeLine.photoIds.map((id) => <li key={id}><Photo id={id} alt="Issue photo" onDelete={() => onDeletePhoto(activeLine, id)} /></li>)}</ul> : null}
                        {(activeLine.photoIds?.length ?? 0) < 5 ? <label htmlFor={`photo-${activeLine.id}`} className={`photo-add-tile${uploadingId === activeLine.id ? ' disabled' : ''}`}>{uploadingId === activeLine.id ? 'Uploading…' : 'Add photo'}</label> : null}
                        <input id={`photo-${activeLine.id}`} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingId === activeLine.id || (activeLine.photoIds?.length ?? 0) >= 5} onChange={(event) => onUploadPhoto(activeLine, event)} />
                      </div>
                      {photoErrors[activeLine.id] ? <p className="error">{photoErrors[activeLine.id]}</p> : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
              {activeMessage ? <p className="error" role="alert">{activeMessage}</p> : null}
            </>
          ) : <p className="lede">This inspection has no checkpoints.</p>}
          {formError ? <p className="alert" role="alert">{formError}</p> : null}
          <footer className="inspection-checkpoint-footer">
            <div className="inspection-checkpoint-footer-left">
              <button type="button" className="inspection-secondary-button" disabled={activeIndex === 0 || pending} onClick={() => setActiveIndex((index) => Math.max(index - 1, 0))}>Previous</button>
              {markedCount > 0 ? <button type="button" className="text-button reset-draft-btn" disabled={pending || saving} onMouseDown={(event) => event.preventDefault()} onClick={resetDraft}>Reset draft</button> : null}
            </div>
            <button type="button" className="inspection-primary-button" disabled={pending || saving} onClick={continueCheckpoint}>{pending ? 'Submitting…' : activeIndex === lines.length - 1 ? isFollowUp ? 'Complete follow-up inspection' : 'Submit inspection' : 'Save & continue'} <span aria-hidden="true">→</span></button>
          </footer>
        </form>
      </main>
    </div>
  )
}
