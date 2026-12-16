export default function Preview({ data }) {
  const b = data?.basics || {};
  const contact = [b.email, b.phone, b.location, ...(b.links || [])]
    .map((s) => (s || '').trim())
    .filter(Boolean);

  const education = data?.education || [];
  const experience = data?.experience || [];
  const projects = data?.projects || [];
  const skills = (data?.skills || []).filter(Boolean);
  const certifications = (data?.certifications || []).filter(Boolean);

  return (
    <article className={`sheet ${data?.template || 'classic'}`} aria-label="Resume preview">
      <header className="sheet-header">
        <h1>{b.name || 'Your Name'}</h1>
        {contact.length > 0 && <p className="sheet-contact">{contact.join(' | ')}</p>}
      </header>

      {b.summary && (
        <section className="sheet-sec">
          <h2>Summary</h2>
          <p>{b.summary}</p>
        </section>
      )}

      {experience.length > 0 && (
        <section className="sheet-sec">
          <h2>Experience</h2>
          {experience.map((e, i) => (
            <div key={i} className="sheet-item">
              <div className="sheet-row">
                <span>
                  {[e.role, e.company].filter(Boolean).join(', ')}
                </span>
                <span>{[e.from, e.to].filter(Boolean).join(' - ')}</span>
              </div>
              {(e.points || []).filter(Boolean).length > 0 && (
                <ul>
                  {e.points.filter(Boolean).map((p, j) => (
                    <li key={j}>{p}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {projects.length > 0 && (
        <section className="sheet-sec">
          <h2>Projects</h2>
          {projects.map((p, i) => (
            <div key={i} className="sheet-item">
              <div className="sheet-row">
                <span>{p.name}</span>
                <span>{(p.stack || []).filter(Boolean).join(', ')}</span>
              </div>
              {(p.points || []).filter(Boolean).length > 0 && (
                <ul>
                  {p.points.filter(Boolean).map((pt, j) => (
                    <li key={j}>{pt}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {education.length > 0 && (
        <section className="sheet-sec">
          <h2>Education</h2>
          {education.map((ed, i) => (
            <div key={i} className="sheet-item">
              <div className="sheet-row">
                <span>
                  {[ed.degree, ed.institute].filter(Boolean).join(', ')}
                </span>
                <span>
                  {[ed.from, ed.to].filter(Boolean).join(' - ')}
                  {ed.score ? ` (${ed.score})` : ''}
                </span>
              </div>
            </div>
          ))}
        </section>
      )}

      {skills.length > 0 && (
        <section className="sheet-sec">
          <h2>Skills</h2>
          <p>{skills.join(', ')}</p>
        </section>
      )}

      {certifications.length > 0 && (
        <section className="sheet-sec">
          <h2>Certifications</h2>
          <p>{certifications.join(', ')}</p>
        </section>
      )}
    </article>
  );
}
