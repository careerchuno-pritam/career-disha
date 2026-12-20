// Career Disha scoring + matching engine (pure functions, no network, no DOM).
// This mirrors the database function public.compute_results() exactly, so guests get
// the same answers on-device (their answers never leave the browser) and signed-in
// users get the server-authoritative copy. tests/engine.test.mjs checks the parity.

export const DIMS = ['love', 'skills', 'world', 'paid'];

// Weights from the product brief. Each career also carries its own 0-100 relevance profile.
export const COEF = { love: 0.25, skills: 0.30, world: 0.20, paid: 0.25 };

export const SCORE_FOR_ALIGNED = 60;   // user must score at least this on a dimension ...
export const WEIGHT_FOR_ALIGNED = 70;  // ... that the career weights at least this much
export const SCORE_FOR_DEVELOP = 50;   // below this on a heavily weighted dimension = "needs development"
export const DEVELOPING_BELOW = 60;    // dimensions under this are shown as "developing"

export const round1 = (x) => Math.round((x + Number.EPSILON) * 10) / 10;

/** answers: { "1": 1..5, ... } keyed by question id. questions: [{id, dimension}] */
export function scoreAnswers(questions, answers) {
  if (!answers || typeof answers !== 'object') throw new Error('invalid_answers');
  const sums = { love: 0, skills: 0, world: 0, paid: 0 };
  const counts = { love: 0, skills: 0, world: 0, paid: 0 };
  for (const q of questions) {
    const raw = answers[String(q.id)];
    const v = typeof raw === 'string' && /^[1-5]$/.test(raw) ? Number(raw) : raw;
    if (!Number.isInteger(v) || v < 1 || v > 5) throw new Error('invalid_answers');
    sums[q.dimension] += v - 1;
    counts[q.dimension] += 1;
  }
  const out = {};
  for (const d of DIMS) {
    if (!counts[d]) throw new Error('invalid_answers');
    out[d] = round1((100 * (sums[d] / counts[d])) / 4);
  }
  return out;
}

/** Strongest dimension; ties go to the earlier one in love, skills, world, paid order. */
export function strongestDimension(scores) {
  let best = DIMS[0];
  for (const d of DIMS) if (scores[d] > scores[best]) best = d;
  return best;
}

/** Dimensions under 60, weakest first (ties in dimension order). */
export function developingDimensions(scores) {
  return DIMS.map((d, i) => ({ d, i, s: scores[d] }))
    .filter((x) => x.s < DEVELOPING_BELOW)
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.d);
}

/**
 * Weighted alignment, normalised to 0-100:
 *   sum(coef_i * user_i * careerWeight_i) / sum(coef_i * careerWeight_i)
 * The four user scores stay separate until this point.
 */
export function careerMatchScore(scores, career) {
  const w = { love: career.love_w, skills: career.skills_w, world: career.world_w, paid: career.paid_w };
  let num = 0;
  let den = 0;
  for (const d of DIMS) {
    num += COEF[d] * scores[d] * w[d];
    den += COEF[d] * w[d];
  }
  if (den === 0) return null;
  return round1(num / den);
}

/** Top careers: highest alignment first, at most `perCategory` from one category. */
export function matchCareers(scores, careers, { max = 5, perCategory = 2 } = {}) {
  const scored = careers
    .filter((c) => c.active !== false)
    .map((c) => ({ c, score: careerMatchScore(scores, c) }))
    .filter((x) => x.score !== null)
    .sort((a, b) => b.score - a.score || (a.c.slug < b.c.slug ? -1 : 1));

  const taken = {};
  const picked = [];
  for (const x of scored) {
    const n = taken[x.c.category] || 0;
    if (n >= perCategory) continue;
    taken[x.c.category] = n + 1;
    picked.push(x);
    if (picked.length === max) break;
  }

  return picked.map((x, i) => {
    const c = x.c;
    const w = { love: c.love_w, skills: c.skills_w, world: c.world_w, paid: c.paid_w };
    const den = DIMS.reduce((s, d) => s + COEF[d] * w[d], 0);
    return {
      career_id: c.id,
      slug: c.slug,
      title: c.title,
      category: c.category,
      score: x.score,
      rank: i + 1,
      weights: w,
      importance: Object.fromEntries(DIMS.map((d) => [d, Math.round((100 * COEF[d] * w[d]) / den)])),
      aligned: DIMS.filter((d) => scores[d] >= SCORE_FOR_ALIGNED && w[d] >= WEIGHT_FOR_ALIGNED),
      develop: DIMS.filter((d) => scores[d] < SCORE_FOR_DEVELOP && w[d] >= WEIGHT_FOR_ALIGNED),
    };
  });
}

export function computeResults(questions, careers, answers) {
  const scores = scoreAnswers(questions, answers);
  return {
    scores,
    strongest: strongestDimension(scores),
    developing: developingDimensions(scores),
    matches: matchCareers(scores, careers),
  };
}

/**
 * Roadmap for one career at one stage band. A career-specific set for the band replaces the
 * generic template, so a Class 9 student never receives a final-year roadmap.
 */
export function pickRoadmap(steps, careerId, band) {
  const forBand = steps.filter((s) => s.band === band && s.active !== false);
  const specific = forBand.filter((s) => s.career_id === careerId);
  const chosen = (specific.length ? specific : forBand.filter((s) => !s.career_id))
    .slice()
    .sort((a, b) => a.position - b.position);
  const out = { short: [], medium: [], long: [] };
  for (const s of chosen) out[s.horizon].push(s);
  return out;
}

export function bandForStage(stages, stageCode) {
  const s = stages.find((x) => x.code === stageCode);
  return s ? s.roadmap_band : 'school_senior';
}
