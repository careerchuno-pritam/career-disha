# Career Disha

Educational-stage-aware, multilingual (22 scheduled languages), privacy-first Ikigai career discovery, built with MBLM School.
Static front end (vanilla ES modules) + Supabase (Postgres, RLS, Auth) + two Vercel serverless functions.

## Run / test
- `npm test` (engine: formula, DB parity, stage roadmaps) · `npm run check:locales`
- Serve `public/` with any static server.

## Environment variables (Vercel dashboard only; never in code)
| Name | Purpose |
|---|---|
| SUPABASE_SERVICE_ROLE_KEY | server-only; used by /api/consent and /api/retention |
| SMTP_URL | e.g. smtps://user:pass@smtp.host:465 (guardian emails) |
| MAIL_FROM | sender address |
| SITE_URL | e.g. https://career-disha.vercel.app |
| CRON_SECRET | any long random string (protects /api/retention) |

## Manual steps
1. Set the env vars above and redeploy.
2. Supabase Auth: Site URL + redirect URLs = your Vercel URL; add custom SMTP (default mail is rate-limited).
3. Sign up once, then insert yourself into `admins` (SQL editor: `insert into admins(user_id) select id from auth.users where email='...'`).
4. Set `GRIEVANCE_EMAIL` in `public/js/config.js`; `ENABLE_GOOGLE` after configuring Google in Supabase.
5. Human review of Hindi and other languages, then mark them reviewed in Admin > Translations. Only English is marked reviewed.
6. Legal review of the Privacy Policy, Terms and Guardian pages before any live use with under-18 users; then set `testing_mode` to false.

## Privacy model
Admins see aggregate analytics only (groups under `min_group_size` hidden). Guests' answers never leave the device.
Under-18 accounts cannot save results until guardian consent (school code or one-time emailed link created server-side).
Retention 24 months then anonymised; deletion requests due in 30 days. This project makes no claim of legal compliance.
