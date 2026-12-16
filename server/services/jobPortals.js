const stripHtml = (html = '') =>
  String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

async function fetchRemotive(query) {
  const url = `https://remotive.com/api/remote-jobs?limit=12&search=${encodeURIComponent(query || '')}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'OmniApplyBot/1.0 (academic project)' },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.jobs || []).slice(0, 10).map((j) => ({
    source: 'Remotive',
    title: j.title || '',
    company: j.company_name || 'Unknown',
    logoUrl: j.company_logo || '',
    location: j.candidate_required_location || 'Remote',
    url: j.url || '',
    description: stripHtml(j.description).slice(0, 8000),
    recruiterEmail: '',
    postedAt: j.publication_date || null,
  }));
}

async function fetchArbeitnow(query) {
  const res = await fetch('https://www.arbeitnow.com/api/job-board-api', {
    headers: { 'User-Agent': 'OmniApplyBot/1.0 (academic project)' },
  });
  if (!res.ok) return [];
  const data = await res.json();
  const q = (query || '').trim().toLowerCase();
  const list = (data.data || []).filter((j) => {
    if (!q) return true;
    const hay = `${j.title || ''} ${j.company_name || ''} ${(j.tags || []).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });
  return list.slice(0, 10).map((j) => ({
    source: 'Arbeitnow',
    title: j.title || '',
    company: j.company_name || 'Unknown',
    logoUrl: '',
    location: j.location || (j.remote ? 'Remote' : ''),
    url: j.url || '',
    description: stripHtml(j.description).slice(0, 8000),
    recruiterEmail: '',
    postedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : null,
  }));
}

async function searchPublicPortals(query = '') {
  const [remotive, arbeitnow] = await Promise.allSettled([
    fetchRemotive(query),
    fetchArbeitnow(query),
  ]);
  const combined = [
    ...(remotive.status === 'fulfilled' ? remotive.value : []),
    ...(arbeitnow.status === 'fulfilled' ? arbeitnow.value : []),
  ];
  return combined.filter((j) => j.url && j.title);
}

module.exports = { searchPublicPortals };
