# OmniApply

**One Profile. Every Application. Zero Repetition.**

OmniApply is a full-stack resume builder and AI-assisted job application platform. Users create their profile once, export ATS-friendly PDF resumes, add target companies, and let a scheduled n8n agent discover job openings, tailor resumes without inventing facts, and submit applications in manual or autonomous mode.

## Links

| Resource | Link |
| --- | --- |
| Live application | https://omni-apply-henna.vercel.app |
| Backend API | https://omni-apply-henna.vercel.app/api |
| API health check | https://omni-apply-henna.vercel.app/api/health |
| GitHub repository | https://github.com/SudeeptoBhakat/omni-apply |
| n8n workflow | [`n8n/omniapply-agent.json`](n8n/omniapply-agent.json) |

## Architecture
- **Front end (`client/`):** React + Vite, Instrument Sans, live A4 preview, 1.5s debounced autosave
- **Resume import (`server/services/resumeImport.js`, `server/routes/resumes.js`, `client/src/ResumeBuilder.jsx`):** Upload a PDF, DOCX, TXT or MD resume (max 4 MB); the backend extracts text and uses AI to auto-fill resume fields, with an undo option and live side-by-side preview
- **API (`server/`):** Node.js + Express, Mongoose (MongoDB), JWT auth, Helmet, rate limiting
- **PDF (`server/services/pdf.js`):** Puppeteer HTML-to-A4 PDF across 3 single-column ATS-safe templates (`classic`, `compact`, `plain`)
- **Discovery (`server/services/scraper.js`, `jobPortals.js`):** Playwright scanner (`OmniApplyBot/1.0`, `robots.txt` check, SSRF protection) + Remotive & Arbeitnow public job portal search
- **AI & Guard (`server/services/ai.js`, `guard.js`):** Mistral chat completions API (`mistral-small-latest`) with Groq fallback (`openai/gpt-oss-20b`), plus pure-code fact guard (`findInvented`)
- **Scheduler (`n8n/omniapply-agent.json`):** 6-hour n8n orchestration workflow
- **Admin panel (`server/routes/admin.js`, `client/src/AdminPanel.jsx`):** role-protected dashboard with platform-wide activity audit log and per-user inspection of resumes, targets, applications, and activity history
- **Test Site (`test-site/`):** Local fake careers site and application form (including a CAPTCHA-gated route)

## Local Setup

1. **Configure environment**
   Copy `server/.env.example` to `server/.env` and fill in `MONGO_URI`, `JWT_SECRET`, `AGENT_KEY`, and `AI_API_KEY` (plus optional `GROQ_API_KEY`).
   For the dev client you can optionally copy `client/.env` with `VITE_API_URL=http://localhost:5000/api`; `.env` files are gitignored and must never be committed.

2. **Install dependencies**
   ```bash
   cd server && npm install
   cd ../client && npm install
   ```

3. **Run services**
   ```bash
   # Terminal 1: API
   cd server && npm start

   # Terminal 2: Front end
   cd client && npm run dev

   # Terminal 3 (optional local test site)
   node test-site/server.js
   ```

4. **Import n8n workflow**
   Import `n8n/omniapply-agent.json` into n8n. The workflow defaults to the production API URL `https://omni-apply-henna.vercel.app`. Configure the `AGENT_KEY` as a Header Auth credential (`x-agent-key`) or in the HTTP Request nodes' header parameters; self-hosted n8n can also use `AGENT_KEY` and `API_URL` environment variables.

## Admin Panel

Accounts with the `admin` role see an **Admin** tab in the app. The panel includes:

- **Overview:** platform totals, application status breakdown, recent activity, and newest users
- **Users:** searchable user list with counts and last-active time
- **Activity log:** filterable feed of auth, profile, resume, target, job, application, and agent events
- **User inspection:** view a user's activity timeline, resumes (with live preview), target companies, and applications with status history

Admin access is granted by role in the database, never through public registration. After registering an account, promote it with:

```bash
cd server
npm run make-admin -- user@example.com
```

Use `npm run make-admin -- user@example.com --revoke` to remove admin access. For production against `server/.env.production.local`:

```powershell
$env:ENV_FILE=".env.production.local"; npm run make-admin -- user@example.com
```

## Deploying to Vercel

The repository is configured as a single Vercel project (`vercel.json`):

- **Front end:** static build from `client/` served at `/`
- **API:** Express app wrapped for serverless in `server/api.js` and exposed at `/api/*` via `api/index.js`
- **PDF & browser automation:** falls back to `@sparticuz/chromium` + `puppeteer-core`/Playwright when running on Vercel

Set these environment variables in the Vercel project (Production):

| Variable | Value |
| --- | --- |
| `MONGO_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | long random string |
| `AGENT_KEY` | long random string shared with n8n |
| `AI_API_KEY` | Mistral API key |
| `AI_MODEL` | `mistral-small-latest` |
| `GROQ_API_KEY` | optional Groq fallback key |
| `GROQ_MODEL` | `openai/gpt-oss-20b` |
| `CLIENT_URL` | production URL, e.g. `https://<project>.vercel.app` |
| `ALLOW_LOCAL_TEST_SITE` | `false` |

In production the client always calls the same-origin `/api` path. `VITE_API_URL` is only read during local development, so a local `client/.env` cannot leak into production builds. `.vercelignore` also keeps local env files out of CLI deployments. For the n8n workflow, point `API_URL` at the production deployment URL and use the same `AGENT_KEY`.

## Docker Compose

```bash
docker compose up -d --build
```

This starts MongoDB (`mongo`), the Express API (`api` on `:5000`), and n8n (`n8n` on `:5678`).

## Running Tests

```bash
cd server
node --test tests/*.test.js
```

## License

This project is licensed under the [MIT License](LICENSE).

Copyright © 2026 Sudeepto Bhakat.
