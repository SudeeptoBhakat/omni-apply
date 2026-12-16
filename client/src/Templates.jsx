const TEMPLATE_LIST = [
  {
    id: 'classic',
    name: 'Classic',
    desc: 'Arial 10.5pt with ruled section headings.',
  },
  {
    id: 'compact',
    name: 'Compact',
    desc: 'Calibri 9.8pt with tighter spacing for dense resumes.',
  },
  {
    id: 'plain',
    name: 'Plain',
    desc: 'Times New Roman serif without horizontal rules.',
  },
];

export default function Templates({ selected, onSelect, onBack }) {
  return (
    <div className="panel">
      <div className="templates-head">
        <div>
          <h2 style={{ margin: 0 }}>Template</h2>
          <p className="muted-sm">
            Single-column, ATS-safe layouts with selectable text.
          </p>
        </div>
        <button type="button" className="btn" onClick={onBack}>
          Back to builder
        </button>
      </div>

      <div className="template-grid">
        {TEMPLATE_LIST.map((t) => {
          const isSelected = selected === t.id;
          return (
            <div
              key={t.id}
              className={`template-card ${isSelected ? 'selected' : ''}`}
            >
              <div className={`template-thumb thumb-${t.id}`} aria-hidden="true">
                <div className="thumb-title" />
                <div className="thumb-sub" />
                <div className="thumb-rule" />
                <div className="thumb-line" />
                <div className="thumb-line short" />
                <div className="thumb-rule" />
                <div className="thumb-line" />
                <div className="thumb-line" />
                <div className="thumb-line short" />
              </div>
              <div className="template-foot">
                <div>
                  <strong>{t.name}</strong>
                  <div className="muted-sm">{t.desc}</div>
                </div>
                <button
                  type="button"
                  className={`btn ${isSelected ? 'btn-primary' : ''}`}
                  onClick={() => onSelect(t.id)}
                >
                  {isSelected ? 'Selected' : 'Use'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
