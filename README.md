# Career Disha

Educational-stage-aware, multilingual (22 scheduled languages), privacy-first Ikigai career discovery, built with MBLM School.
Static front end (vanilla ES modules) + Supabase (Postgres, RLS, Auth) + two Vercel serverless functions.

## Run / test
- `npm test` (engine: formula, DB parity, stage roadmaps) · `npm run check:locales`
- Serve `public/` with any static server.

## Environment variables (Vercel dashboard only; never in code)
| Name | Purpose |
|---|---|
| SUPABASE_SERVICE_ROLE_KEY | server-only; used by /api/admin and /api/retention |
| ADMIN_TOKEN | long random secret (32+ chars). The admin opens `https://<site>/#/admin/<ADMIN_TOKEN>` |
| CRON_SECRET | any long random string (protects /api/retention) |

## Manual steps
1. Set the env vars above and redeploy. Keep the admin link private; rotating ADMIN_TOKEN revokes it.
2. Supabase dashboard > Authentication: turn OFF "Allow new users to sign up" (the site has no accounts).
3. Create school codes in Admin > School codes and give them to schools after they collect guardian consent.
4. Set `GRIEVANCE_EMAIL` in `public/js/config.js`.
5. Human review of Hindi and other languages, then mark them reviewed in Admin > Translations. Only English is marked reviewed.
6. Legal review of the Privacy Policy, Terms and Guardian pages before any live use with under-18 users; then set `testing_mode` to false.

## Privacy model
No accounts. Each browser holds a random key; only its hash is stored. Admin sees aggregate analytics only (groups under `min_group_size` hidden).
Self-declared under-18 results are saved only with a school code (stands for guardian consent). Retention 24 months; users can delete everything from their device at any time. This project makes no claim of legal compliance.
