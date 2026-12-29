const MISTRAL_API = 'https://api.mistral.ai/v1/chat/completions';
const GROQ_API = 'https://api.groq.com/openai/v1/chat/completions';

function parseJsonReply(text = '') {
  const cleaned = String(text)
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(cleaned);
}

async function callProvider(url, apiKey, model, system, user, useJsonFormat = true) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const body = {
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    };
    if (useJsonFormat) {
      body.response_format = { type: 'json_object' };
    }
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      if (useJsonFormat && res.status === 400) {
        return callProvider(url, apiKey, model, system, user, false);
      }
      const err = new Error(`AI request failed: ${res.status} ${detail.slice(0, 200)}`);
      err.status = res.status;
      err.retryable = res.status === 429 || res.status >= 500;
      throw err;
    }
    const data = await res.json();
    return parseJsonReply(data.choices[0].message.content);
  } finally {
    clearTimeout(timeout);
  }
}

async function chatWithRetry(url, apiKey, model, system, user) {
  try {
    return await callProvider(url, apiKey, model, system, user);
  } catch (err) {
    const isRetryable =
      err.retryable || err.name === 'AbortError' || err.code === 'ECONNRESET';
    if (!isRetryable) throw err;
    await new Promise((r) => setTimeout(r, 1500));
    return await callProvider(url, apiKey, model, system, user);
  }
}

async function chat(system, user) {
  const mistralKey = process.env.AI_API_KEY;
  const mistralModel = process.env.AI_MODEL || 'mistral-small-latest';
  const groqKey = process.env.GROQ_API_KEY;
  const groqModel = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';

  if (mistralKey) {
    try {
      return await chatWithRetry(MISTRAL_API, mistralKey, mistralModel, system, user);
    } catch (err) {
      if (!groqKey) throw err;
    }
  }

  if (groqKey) {
    return await chatWithRetry(GROQ_API, groqKey, groqModel, system, user);
  }

  throw new Error('No AI_API_KEY or GROQ_API_KEY configured');
}

async function extractKeywords(jobText) {
  const out = await chat(
    'Extract hiring requirements. Reply as JSON: {"skills":[],"tools":[],"keywords":[]}. Use only words that appear in the text.',
    String(jobText || '').slice(0, 6000)
  );
  const all = [
    ...(out.skills || []),
    ...(out.tools || []),
    ...(out.keywords || []),
  ];
  return [...new Set(all.map((k) => String(k).trim().toLowerCase()).filter(Boolean))];
}

async function parseResumeDocument(text) {
  const system =
    'You extract structured resume data from raw resume text. ' +
    'Return ONLY valid JSON with this exact shape: ' +
    '{"basics":{"name":"","email":"","phone":"","location":"","links":[],"summary":""},' +
    '"education":[{"institute":"","degree":"","from":"","to":"","score":""}],' +
    '"experience":[{"role":"","company":"","from":"","to":"","points":[]}],' +
    '"projects":[{"name":"","stack":[],"points":[]}],' +
    '"skills":[],"certifications":[]}. ' +
    'Use ONLY facts that appear in the text. Never invent, guess, or embellish employers, degrees, dates, skills, links, or numbers. ' +
    'If a field is not present, use "" or []. ' +
    'Keep each bullet point as a concise string, one per achievement. ' +
    'Keep dates exactly as written in the document (for example "Jun 2024" or "2023 - Present"). ' +
    'Put links (LinkedIn, GitHub, portfolio) in basics.links as full URLs. ' +
    'Put education entries in education, work/internship entries in experience, personal or academic projects in projects, and certifications in certifications.';

  return chat(system, String(text || '').slice(0, 18000));
}

async function tailorResume(resume, jobText, keywords) {
  const system =
    'You edit a resume for one specific job. Reorder and rephrase existing content only. ' +
    'Never add a skill, tool, employer, degree, institute, certification, project, project technology or number that is not already in the resume. ' +
    'Never change basics.name, basics.email, basics.phone, basics.location, or basics.links. ' +
    'Put the most relevant items first. Reply as JSON in the exact same shape as the input resume.';

  const user = JSON.stringify({
    job: String(jobText || '').slice(0, 4000),
    keywords,
    resume,
  });

  return chat(system, user);
}

module.exports = { extractKeywords, tailorResume, parseResumeDocument, chat };
