// Every static t('key') used in the code must exist in en.json; other locales may be partial (they fall back to English).
import { readFileSync, readdirSync } from 'node:fs';
const en = JSON.parse(readFileSync('public/locales/en.json', 'utf8'));
let bad = 0;
for (const f of readdirSync('public/js').filter((x) => x.endsWith('.js') && x !== 'i18n.js')) {
  const src = readFileSync(`public/js/${f}`, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*'([^']+)'/g)) if (!(m[1] in en)) { console.log(`MISSING ${m[1]}  (${f})`); bad++; }
  for (const m of src.matchAll(/\bt\(\s*`([^`$]+)`/g)) if (!(m[1] in en)) { console.log(`MISSING ${m[1]}  (${f})`); bad++; }
}
// dynamic families
const fam = { 'dim.': ['love', 'skills', 'world', 'paid'], 'role.': ['student', 'teacher', 'mentor', 'counsellor'], 'rm.horizon.': ['short', 'medium', 'long'],
  'consent.status.': ['not_required', 'pending', 'granted', 'denied', 'withdrawn'], 'delete.status.': ['pending', 'completed', 'in_progress', 'rejected', 'cancelled'],
  'admin.tab.': ['analytics', 'careers', 'translations', 'codes', 'deletions', 'audit'], 'admin.cat.': ['school', 'college', 'other'], 'admin.review.': ['draft', 'reviewed'],
  'home.dim.': ['love', 'skills', 'world', 'paid'], 'opt.agree.': ['1', '2', '3', '4', '5'],
  'title.': ['home', 'assessment', 'results', 'careers', 'career', 'login', 'signup', 'forgot', 'reset', 'onboarding', 'consent', 'dashboard', 'profile', 'shared', 'admin', 'privacy', 'terms', 'guardian-info', 'delete-data'].map((x) => x.replace('-', '_')),
  'err.': ['guardian_consent_required', 'privacy_notice_required', 'deletion_pending', 'too_many_attempts', 'invalid_answers', 'not_authenticated', 'not_allowed'] };
for (const [p, vs] of Object.entries(fam)) for (const v of vs) if (!(p + v in en)) { console.log(`MISSING ${p + v}`); bad++; }
console.log(bad ? `${bad} missing keys` : `locale parity OK (${Object.keys(en).length} English keys)`);
process.exit(bad ? 1 : 0);
