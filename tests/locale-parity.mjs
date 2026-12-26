// Every static t('key') used in the code must exist in en.json; other locales may be partial (they fall back to English).
import { readFileSync, readdirSync } from 'node:fs';
const en = JSON.parse(readFileSync('public/locales/en.json', 'utf8'));
let bad = 0;
for (const f of readdirSync('public/js').filter((x) => x.endsWith('.js') && x !== 'i18n.js')) {
  const src = readFileSync(`public/js/${f}`, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*'([^']+)'/g)) if (!(m[1] in en)) { console.log(`MISSING ${m[1]}  (${f})`); bad++; }
  for (const m of src.matchAll(/\bt\(\s*`([^`$]+)`/g)) if (!(m[1] in en)) { console.log(`MISSING ${m[1]}  (${f})`); bad++; }
}
const dims = ['love', 'skills', 'world', 'paid'];
const fam = {
  'dim.': dims, 'home.dim.': dims, 'role.': ['student', 'teacher', 'mentor', 'counsellor'], 'rm.horizon.': ['short', 'medium', 'long'],
  'admin.tab.': ['analytics', 'careers', 'translations', 'codes', 'audit'], 'admin.cat.': ['school', 'college', 'other'], 'admin.review.': ['draft', 'reviewed'],
  'opt.agree.': ['1', '2', '3', '4', '5'], 'results.not_saved.': ['local', 'consent', 'code', 'attempts', 'error'],
  'title.': ['home', 'assessment', 'results', 'careers', 'career', 'my', 'privacy', 'terms', 'guardian_info', 'delete_data', 'admin'],
  'err.': ['guardian_consent_required', 'privacy_notice_required', 'too_many_attempts', 'invalid_answers', 'not_allowed', 'generic', 'rate_limit', 'invalid_code'],
};
for (const [p, vs] of Object.entries(fam)) for (const v of vs) if (!(p + v in en)) { console.log(`MISSING ${p + v}`); bad++; }
for (let i = 1; i <= 12; i++) if (!(`q.${i}.text` in en)) { console.log(`MISSING q.${i}.text`); bad++; }
console.log(bad ? `${bad} missing keys` : `locale parity OK (${Object.keys(en).length} English keys)`);
process.exit(bad ? 1 : 0);
