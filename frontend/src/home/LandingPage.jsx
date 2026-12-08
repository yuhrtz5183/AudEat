import { useEffect, useState } from 'react'
import { Link } from 'react-router'

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Inspect on an 8-point checklist',
    description:
      'Inspectors evaluate food temperatures, raw meat separation, sanitation, pest control, labeling, and waste handling with notes and issue photos.',
  },
  {
    number: '02',
    title: 'Issue clear remediation tickets',
    description:
      'Flagged violations turn into tracked tickets with required corrective actions and deadlines, surfacing overdue items first.',
  },
  {
    number: '03',
    title: 'Verify fixes with photo proof',
    description:
      'Store owners submit repair notes and photos. Inspectors approve the fix, ask for clearer evidence, or schedule a follow-up visit.',
  },
]

const PREVIEW_VIEWS = {
  inspector: {
    label: 'Inspector view',
    eyebrow: 'Blue Plate Diner · 412 Main St',
    title: 'Inspection & Review Queue',
    rows: [
      {
        title: 'Cold food held at 41°F (5°C) or below',
        detail: 'Walk-in cooler checked · temperature logged',
        badge: 'Compliant',
        tone: 'status-approved',
        accent: 'approved',
      },
      {
        title: 'Stored food labeled with use-by date',
        detail: 'Ticket due in 3 days · photo proof submitted',
        badge: 'Awaiting review',
        tone: 'status-pending',
        accent: 'pending',
      },
      {
        title: 'Raw meat stored below ready-to-eat food',
        detail: 'Follow-up inspection scheduled in 2 days',
        badge: 'Follow-up',
        tone: 'status-rejected',
        accent: 'flagged',
      },
    ],
  },
  owner: {
    label: 'Store owner view',
    eyebrow: 'Your Store · Nearest Deadline First',
    title: 'Open Remediation Tickets',
    rows: [
      {
        title: 'Repair walk-in cooler & log temperatures',
        detail: 'Due 2 days ago · repair photo & note required',
        badge: 'Overdue',
        tone: 'overdue-badge',
        accent: 'flagged',
      },
      {
        title: 'Label & date every container in walk-in',
        detail: 'Closer photo requested by inspector',
        badge: 'Action needed',
        tone: 'status-rejected',
        accent: 'flagged',
      },
      {
        title: 'Seal dry-storage gaps & pest visit',
        detail: 'Evidence reviewed and signed off',
        badge: 'Approved',
        tone: 'status-approved',
        accent: 'approved',
      },
    ],
  },
}

export default function LandingPage() {
  const [previewRole, setPreviewRole] = useState('inspector')
  const preview = PREVIEW_VIEWS[previewRole]

  useEffect(() => {
    document.title = 'AudEat — Food & Beverage Inspection Record'
  }, [])

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-container landing-nav">
          <Link className="brand brand-link" to="/">
            <span>AudEat</span>
          </Link>

          <nav className="landing-links" aria-label="Primary">
            <a href="#how-it-works">How it works</a>
            <a href="#for-inspectors">Inspectors</a>
            <a href="#for-owners">Store owners</a>
          </nav>

          <div className="landing-auth-actions">
            <Link className="action-link secondary-action nav-btn" to="/login">
              Sign in
            </Link>
            <Link className="action-link nav-btn" to="/register">
              Create account
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-container hero-grid">
            <div className="hero-copy">
              <p className="hero-eyebrow">Food &amp; Beverage Inspection Record</p>
              <h1>Clear inspections. Verified fixes. Safer kitchens.</h1>
              <p className="hero-lede">
                AudEat brings food-safety inspectors and store owners onto one shared record—from
                8-point checklist walkthroughs to remediation deadlines, photo evidence, and
                follow-up sign-off.
              </p>
              <div className="hero-actions">
                <Link className="action-link hero-cta" to="/login">
                  Sign in to AudEat
                </Link>
                <Link className="action-link secondary-action hero-cta" to="/register">
                  Create an account
                </Link>
              </div>
              <p className="hero-note">
                Choose an <strong>Inspector</strong> account to audit registered stores, or a{' '}
                <strong>Store owner</strong> account to manage your store&apos;s remediation tickets.
              </p>
            </div>

            <aside className="hero-preview" aria-label="Workspace preview">
              <div className="preview-tabs" role="tablist" aria-label="Preview role">
                {Object.entries(PREVIEW_VIEWS).map(([key, item]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={previewRole === key}
                    className={previewRole === key ? 'preview-tab active' : 'preview-tab'}
                    onClick={() => setPreviewRole(key)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="preview-card" role="tabpanel">
                <p className="preview-eyebrow">{preview.eyebrow}</p>
                <h2 className="preview-title">{preview.title}</h2>
                <ul className="preview-list">
                  {preview.rows.map((row) => (
                    <li key={row.title} className={`preview-item preview-item-${row.accent}`}>
                      <div>
                        <p className="preview-item-title">{row.title}</p>
                        <p className="preview-item-detail">{row.detail}</p>
                      </div>
                      <span className={`badge ${row.tone}`}>{row.badge}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </section>

        <section id="how-it-works" className="landing-section landing-section-alt">
          <div className="landing-container">
            <div className="section-head">
              <p className="section-eyebrow">Workflow</p>
              <h2>One continuous audit trail from walkthrough to resolution</h2>
              <p className="lede">
                No lost clipboards or scattered emails. Every inspection result, photo, and review
                decision stays attached to the store record.
              </p>
            </div>

            <ol className="steps-grid">
              {WORKFLOW_STEPS.map((step) => (
                <li key={step.number} className="step-card">
                  <span className="step-number">{step.number}</span>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="landing-section">
          <div className="landing-container roles-showcase">
            <article id="for-inspectors" className="role-showcase-card">
              <p className="section-eyebrow">For Inspectors</p>
              <h2>Audit every store and triage follow-ups</h2>
              <p className="lede">
                Search registered establishments, complete digital checklists on site, and keep
                overdue remediation queues moving.
              </p>
              <ul className="feature-list">
                <li>Search all registered stores and review past inspections</li>
                <li>Start or resume draft inspections with comments and issue photos</li>
                <li>Create remediation tickets with custom instructions and deadlines</li>
                <li>Approve fixes, reject unclear photos, or schedule follow-up visits</li>
              </ul>
              <Link
                className="action-link"
                to="/register"
                state={{ role: 'inspector' }}
              >
                Register as an inspector
              </Link>
            </article>

            <article id="for-owners" className="role-showcase-card">
              <p className="section-eyebrow">For Store Owners</p>
              <h2>Stay ahead of tickets and inspection history</h2>
              <p className="lede">
                A dedicated portal scoped strictly to your store—see what needs attention first and
                prove fixes without guesswork.
              </p>
              <ul className="feature-list">
                <li>View open remediation tickets sorted by nearest deadline</li>
                <li>Spot overdue items and rejected submissions immediately</li>
                <li>Upload fix descriptions and evidence photos directly to each ticket</li>
                <li>Track complete inspection history and violation counts over time</li>
              </ul>
              <Link
                className="action-link"
                to="/register"
                state={{ role: 'owner' }}
              >
                Register your store
              </Link>
            </article>
          </div>
        </section>

        <section className="landing-cta-band">
          <div className="landing-container landing-cta-inner">
            <div>
              <h2>Ready to enter your AudEat workspace?</h2>
              <p>
                Sign in with an existing account or create a new inspector or store owner profile in
                under a minute.
              </p>
            </div>
            <div className="landing-cta-buttons">
              <Link className="action-link cta-light" to="/login">
                Sign in
              </Link>
              <Link className="action-link cta-outline-light" to="/register">
                Create account
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <div className="footer-brand">
            <span className="brand">AudEat</span>
            <p className="footer-copy">
              The food and beverage inspection record for inspectors and store owners.
            </p>
          </div>
          <div className="footer-links">
            <Link to="/login">Sign in</Link>
            <Link to="/register">Create account</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
