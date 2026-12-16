import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import Preview from './Preview';
import Templates from './Templates';

const STEPS = ['Basics', 'Education', 'Experience', 'Projects', 'Skills'];

const EMPTY_RESUME = {
  title: 'Base resume',
  template: 'classic',
  basics: {
    name: '',
    email: '',
    phone: '',
    location: '',
    links: [],
    summary: '',
  },
  education: [],
  experience: [],
  projects: [],
  skills: [],
  certifications: [],
};

export default function ResumeBuilder({ onSelectResume }) {
  const [resumes, setResumes] = useState([]);
  const [resumeId, setResumeId] = useState(null);
  const [data, setData] = useState(EMPTY_RESUME);
  const [step, setStep] = useState(0);
  const [showTemplates, setShowTemplates] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [statusText, setStatusText] = useState('Saved');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const skipNextSave = useRef(true);
  const didInit = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        let list = await api('/resumes');
        if (list.length === 0 && !didInit.current) {
          didInit.current = true;
          const created = await api('/resumes', {
            method: 'POST',
            body: { title: 'Base resume' },
          });
          list = [created];
        }
        if (!active) return;
        setResumes(list);
        const first = list[0];
        skipNextSave.current = true;
        setResumeId(first._id);
        setData({ ...EMPTY_RESUME, ...first, basics: { ...EMPTY_RESUME.basics, ...(first.basics || {}) } });
        if (onSelectResume) onSelectResume(first);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Autosave 1.5s after last edit
  useEffect(() => {
    if (!resumeId) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    setStatusText('Saving...');
    const timer = setTimeout(async () => {
      try {
        const updated = await api(`/resumes/${resumeId}`, {
          method: 'PUT',
          body: data,
        });
        setStatusText('Saved');
        setResumes((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
        if (onSelectResume) onSelectResume(updated);
      } catch (err) {
        setStatusText('Save failed');
        setError(err.message);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [data, resumeId]);

  const setBasics = (key, value) => {
    setData((prev) => ({
      ...prev,
      basics: { ...prev.basics, [key]: value },
    }));
  };

  const updateListItem = (listKey, index, field, value) => {
    setData((prev) => ({
      ...prev,
      [listKey]: prev[listKey].map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const addListItem = (listKey, templateObj) => {
    setData((prev) => ({
      ...prev,
      [listKey]: [...prev[listKey], templateObj],
    }));
  };

  const removeListItem = (listKey, index) => {
    setData((prev) => ({
      ...prev,
      [listKey]: prev[listKey].filter((_, i) => i !== index),
    }));
  };

  const switchResume = (id) => {
    const found = resumes.find((r) => r._id === id);
    if (!found) return;
    skipNextSave.current = true;
    setResumeId(found._id);
    setData({ ...EMPTY_RESUME, ...found, basics: { ...EMPTY_RESUME.basics, ...(found.basics || {}) } });
    setStatusText('Saved');
    if (onSelectResume) onSelectResume(found);
  };

  const createNewResume = async () => {
    try {
      const created = await api('/resumes', {
        method: 'POST',
        body: { title: `Resume ${resumes.length + 1}` },
      });
      setResumes((prev) => [created, ...prev]);
      skipNextSave.current = true;
      setResumeId(created._id);
      setData({ ...EMPTY_RESUME, ...created, basics: { ...EMPTY_RESUME.basics, ...(created.basics || {}) } });
      setStatusText('Saved');
    } catch (err) {
      setError(err.message);
    }
  };

  const downloadPdf = async () => {
    if (!resumeId) return;
    setDownloading(true);
    setError('');
    try {
      const blob = await api(`/resumes/${resumeId}/pdf`, { blob: true });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const safe = (data.basics?.name || 'resume').replace(/[^a-zA-Z0-9_-]+/g, '_');
      link.download = `${safe}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading(false);
    }
  };

  if (loading) return <div className="panel">Loading resume...</div>;

  if (showTemplates) {
    return (
      <Templates
        selected={data.template || 'classic'}
        onSelect={(tpl) => {
          setData((prev) => ({ ...prev, template: tpl }));
          setShowTemplates(false);
        }}
        onBack={() => setShowTemplates(false)}
      />
    );
  }

  return (
    <div className="builder-wrap">
      <div className="builder-toolbar">
        <div className="builder-toolbar-left">
          <ol className="steps" aria-label="Resume sections">
            {STEPS.map((name, i) => (
              <li key={name}>
                <button
                  type="button"
                  className={`step-btn ${i === step ? 'on' : ''}`}
                  onClick={() => setStep(i)}
                >
                  {name}
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="builder-toolbar-right">
          {resumes.length > 1 && (
            <select
              aria-label="Select resume"
              value={resumeId || ''}
              onChange={(e) => switchResume(e.target.value)}
              className="select-compact"
            >
              {resumes.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.title} {r.isBase ? '(Base)' : ''}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => setShowTemplates(true)}
          >
            Templates ({data.template || 'classic'})
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={downloading}
            onClick={downloadPdf}
          >
            {downloading ? 'Exporting...' : 'Download PDF'}
          </button>
          <button type="button" className="btn" onClick={createNewResume}>
            New copy
          </button>
        </div>
      </div>

      {error && (
        <p className="error-msg" role="alert">
          {error}
        </p>
      )}

      <div className="builder">
        <section className="panel form-col">
          {step === 0 && (
            <div>
              <div className="field">
                <label htmlFor="b-name">Name</label>
                <input
                  id="b-name"
                  value={data.basics.name || ''}
                  onChange={(e) => setBasics('name', e.target.value)}
                  placeholder="Asha Roy"
                />
              </div>
              <div className="two-col">
                <div className="field">
                  <label htmlFor="b-email">Email</label>
                  <input
                    id="b-email"
                    type="email"
                    value={data.basics.email || ''}
                    onChange={(e) => setBasics('email', e.target.value)}
                    placeholder="asha@example.com"
                  />
                </div>
                <div className="field">
                  <label htmlFor="b-phone">Phone</label>
                  <input
                    id="b-phone"
                    value={data.basics.phone || ''}
                    onChange={(e) => setBasics('phone', e.target.value)}
                    placeholder="98765 43210"
                  />
                </div>
              </div>
              <div className="two-col">
                <div className="field">
                  <label htmlFor="b-location">Location</label>
                  <input
                    id="b-location"
                    value={data.basics.location || ''}
                    onChange={(e) => setBasics('location', e.target.value)}
                    placeholder="Durgapur"
                  />
                </div>
                <div className="field">
                  <label htmlFor="b-links">Links (comma separated)</label>
                  <input
                    id="b-links"
                    value={(data.basics.links || []).join(', ')}
                    onChange={(e) =>
                      setBasics(
                        'links',
                        e.target.value.split(',').map((s) => s.trim())
                      )
                    }
                    placeholder="github.com/asharoy"
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="b-summary">Summary</label>
                <textarea
                  id="b-summary"
                  rows={3}
                  value={data.basics.summary || ''}
                  onChange={(e) => setBasics('summary', e.target.value)}
                  placeholder="MCA student who builds web applications with React and Node.js."
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              {data.education.map((ed, i) => (
                <div key={i} className="subcard">
                  <div className="subcard-head">
                    <strong>Education {i + 1}</strong>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => removeListItem('education', i)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="field">
                    <label>Institute</label>
                    <input
                      value={ed.institute || ''}
                      onChange={(e) =>
                        updateListItem('education', i, 'institute', e.target.value)
                      }
                      placeholder="Dr. B. C. Roy Engineering College"
                    />
                  </div>
                  <div className="two-col">
                    <div className="field">
                      <label>Degree</label>
                      <input
                        value={ed.degree || ''}
                        onChange={(e) =>
                          updateListItem('education', i, 'degree', e.target.value)
                        }
                        placeholder="MCA"
                      />
                    </div>
                    <div className="field">
                      <label>Score / CGPA</label>
                      <input
                        value={ed.score || ''}
                        onChange={(e) =>
                          updateListItem('education', i, 'score', e.target.value)
                        }
                        placeholder="8.6 CGPA"
                      />
                    </div>
                  </div>
                  <div className="two-col">
                    <div className="field">
                      <label>From</label>
                      <input
                        value={ed.from || ''}
                        onChange={(e) =>
                          updateListItem('education', i, 'from', e.target.value)
                        }
                        placeholder="2025"
                      />
                    </div>
                    <div className="field">
                      <label>To</label>
                      <input
                        value={ed.to || ''}
                        onChange={(e) =>
                          updateListItem('education', i, 'to', e.target.value)
                        }
                        placeholder="2027"
                      />
                    </div>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="btn"
                onClick={() =>
                  addListItem('education', {
                    institute: '',
                    degree: '',
                    from: '',
                    to: '',
                    score: '',
                  })
                }
              >
                Add education
              </button>
            </div>
          )}

          {step === 2 && (
            <div>
              {data.experience.map((exp, i) => (
                <div key={i} className="subcard">
                  <div className="subcard-head">
                    <strong>Experience {i + 1}</strong>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => removeListItem('experience', i)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="two-col">
                    <div className="field">
                      <label>Role</label>
                      <input
                        value={exp.role || ''}
                        onChange={(e) =>
                          updateListItem('experience', i, 'role', e.target.value)
                        }
                        placeholder="Intern"
                      />
                    </div>
                    <div className="field">
                      <label>Company</label>
                      <input
                        value={exp.company || ''}
                        onChange={(e) =>
                          updateListItem('experience', i, 'company', e.target.value)
                        }
                        placeholder="Acme Web"
                      />
                    </div>
                  </div>
                  <div className="two-col">
                    <div className="field">
                      <label>From</label>
                      <input
                        value={exp.from || ''}
                        onChange={(e) =>
                          updateListItem('experience', i, 'from', e.target.value)
                        }
                        placeholder="2026"
                      />
                    </div>
                    <div className="field">
                      <label>To</label>
                      <input
                        value={exp.to || ''}
                        onChange={(e) =>
                          updateListItem('experience', i, 'to', e.target.value)
                        }
                        placeholder="2026"
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>What you did (one point per line)</label>
                    <textarea
                      rows={3}
                      value={(exp.points || []).join('\n')}
                      onChange={(e) =>
                        updateListItem(
                          'experience',
                          i,
                          'points',
                          e.target.value.split('\n')
                        )
                      }
                      placeholder="Built 3 dashboards with React"
                    />
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="btn"
                onClick={() =>
                  addListItem('experience', {
                    role: '',
                    company: '',
                    from: '',
                    to: '',
                    points: [],
                  })
                }
              >
                Add experience
              </button>
            </div>
          )}

          {step === 3 && (
            <div>
              {data.projects.map((proj, i) => (
                <div key={i} className="subcard">
                  <div className="subcard-head">
                    <strong>Project {i + 1}</strong>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => removeListItem('projects', i)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="two-col">
                    <div className="field">
                      <label>Project name</label>
                      <input
                        value={proj.name || ''}
                        onChange={(e) =>
                          updateListItem('projects', i, 'name', e.target.value)
                        }
                        placeholder="Inventory tracker"
                      />
                    </div>
                    <div className="field">
                      <label>Tech stack (comma separated)</label>
                      <input
                        value={(proj.stack || []).join(', ')}
                        onChange={(e) =>
                          updateListItem(
                            'projects',
                            i,
                            'stack',
                            e.target.value.split(',').map((s) => s.trim())
                          )
                        }
                        placeholder="React, Node.js, MongoDB"
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>What you built (one point per line)</label>
                    <textarea
                      rows={3}
                      value={(proj.points || []).join('\n')}
                      onChange={(e) =>
                        updateListItem(
                          'projects',
                          i,
                          'points',
                          e.target.value.split('\n')
                        )
                      }
                      placeholder="Stock and billing screens for a small shop"
                    />
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="btn"
                onClick={() =>
                  addListItem('projects', { name: '', stack: [], points: [] })
                }
              >
                Add project
              </button>
            </div>
          )}

          {step === 4 && (
            <div>
              <div className="field">
                <label htmlFor="s-skills">Skills (comma separated)</label>
                <textarea
                  id="s-skills"
                  rows={3}
                  value={(data.skills || []).join(', ')}
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      skills: e.target.value.split(',').map((s) => s.trimStart()),
                    }))
                  }
                  placeholder="JavaScript, React, Node.js, MongoDB, Git"
                />
              </div>
              <div className="field">
                <label htmlFor="s-certs">Certifications (comma separated)</label>
                <textarea
                  id="s-certs"
                  rows={2}
                  value={(data.certifications || []).join(', ')}
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      certifications: e.target.value
                        .split(',')
                        .map((s) => s.trimStart()),
                    }))
                  }
                  placeholder="AWS Cloud Practitioner"
                />
              </div>
            </div>
          )}

          <footer className="form-footer">
            <div className="form-footer-btns">
              <button
                type="button"
                className="btn"
                disabled={step === 0}
                onClick={() => setStep((s) => s - 1)}
              >
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={step === STEPS.length - 1}
                onClick={() => setStep((s) => s + 1)}
              >
                Next
              </button>
            </div>
            <span className="save-status" aria-live="polite">
              {statusText}
            </span>
          </footer>
        </section>

        <section className="preview-col">
          <Preview data={data} />
        </section>
      </div>
    </div>
  );
}
