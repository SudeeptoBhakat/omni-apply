const STATUS_META = {
  DISCOVERED: { label: 'Found', tone: 'slate' },
  TAILORED: { label: 'Ready', tone: 'slate' },
  PENDING_APPROVAL: { label: 'To approve', tone: 'amber' },
  APPLIED: { label: 'Applied', tone: 'green' },
  NEEDS_REVIEW: { label: 'Needs review', tone: 'brick' },
  FAILED: { label: 'Failed', tone: 'slate' },
};

export default function StatusBadge({ status, title }) {
  const meta = STATUS_META[status] || { label: status || 'Unknown', tone: 'slate' };
  return (
    <span className={`status-badge tone-${meta.tone}`} title={title || ''}>
      <span className="status-dot" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
