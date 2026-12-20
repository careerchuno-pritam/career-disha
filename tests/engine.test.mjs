import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  scoreAnswers, computeResults, careerMatchScore, matchCareers, pickRoadmap, strongestDimension,
  developingDimensions, DIMS,
} from '../public/js/engine.js';

const here = dirname(fileURLToPath(import.meta.url));
const careers = readFileSync(join(here, 'fixtures/careers.txt'), 'utf8').trim().split('\n').map((l, i) => {
  const [slug, category, love_w, skills_w, world_w, paid_w] = l.split('|');
  return { id: `c${i}`, slug, title: slug, category, love_w: +love_w, skills_w: +skills_w, world_w: +world_w, paid_w: +paid_w, active: true };
});
const questions = [
  ['love', 1], ['love', 2], ['love', 3], ['skills', 4], ['skills', 5], ['skills', 6],
  ['world', 7], ['world', 8], ['world', 9], ['paid', 10], ['paid', 11], ['paid', 12],
].map(([dimension, id]) => ({ id, dimension }));

const ans = (arr) => Object.fromEntries(arr.map((v, i) => [String(i + 1), v]));

// Expected values were produced by the Postgres function public.compute_results() on the live project.
const CASES = {
  A: {
    answers: ans([5, 5, 4, 4, 4, 5, 2, 2, 3, 5, 4, 4]),
    scores: { love: 91.7, skills: 83.3, world: 33.3, paid: 83.3 },
    top: [['pilot', 78.8], ['animator-vfx', 78.2], ['fashion-designer', 78.2], ['film-maker', 78.2], ['musician-artist', 78.2]],
    strongest: 'love', developing: ['world'],
    aligned: { pilot: ['love', 'skills', 'paid'] }, develop: {},
  },
  B: {
    answers: ans([1, 2, 1, 3, 3, 2, 5, 5, 5, 2, 3, 1]),
    scores: { love: 8.3, skills: 41.7, world: 100, paid: 25 },
    top: [['civil-engineer', 47.3], ['cybersecurity-analyst', 46.2], ['electrical-electronics-engineer', 45.9], ['supply-chain-manager', 45.9], ['civil-servant-ias', 45.1]],
    strongest: 'world', developing: ['love', 'paid', 'skills'],
    aligned: { 'civil-engineer': ['world'] }, develop: { 'civil-engineer': ['skills'], 'electrical-electronics-engineer': ['skills', 'paid'], 'civil-servant-ias': ['love'] },
  },
  C: {
    answers: ans([3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3]),
    scores: { love: 50, skills: 50, world: 50, paid: 50 },
    top: [['actuary', 50], ['agriculture-scientist', 50], ['ai-ml-engineer', 50], ['animator-vfx', 50], ['architect', 50]],
    strongest: 'love', developing: ['love', 'skills', 'world', 'paid'], aligned: {}, develop: {},
  },
  D: {
    answers: ans([4, 3, 5, 5, 5, 5, 4, 3, 4, 4, 5, 5]),
    scores: { love: 75, skills: 100, world: 66.7, paid: 91.7 },
    top: [['actuary', 88], ['investment-banker', 87.1], ['management-consultant', 87.1], ['software-engineer', 85.9], ['dentist', 85.7]],
    strongest: 'skills', developing: [],
    aligned: { 'software-engineer': ['love', 'skills', 'world', 'paid'], actuary: ['skills', 'paid'] }, develop: {},
  },
};

for (const [name, c] of Object.entries(CASES)) {
  test(`parity with database engine, case ${name}`, () => {
    const r = computeResults(questions, careers, c.answers);
    assert.deepEqual(r.scores, c.scores);
    assert.equal(r.strongest, c.strongest);
    assert.deepEqual(r.developing, c.developing);
    assert.deepEqual(r.matches.map((m) => [m.slug, m.score]), c.top);
    for (const [slug, dims] of Object.entries(c.aligned)) assert.deepEqual(r.matches.find((m) => m.slug === slug).aligned, dims);
    for (const [slug, dims] of Object.entries(c.develop)) assert.deepEqual(r.matches.find((m) => m.slug === slug).develop, dims);
  });
}

test('four dimension scores stay independent and 0-100', () => {
  const lo = scoreAnswers(questions, ans(Array(12).fill(1)));
  const hi = scoreAnswers(questions, ans(Array(12).fill(5)));
  for (const d of DIMS) { assert.equal(lo[d], 0); assert.equal(hi[d], 100); }
  const mixed = scoreAnswers(questions, ans([5, 5, 5, 1, 1, 1, 3, 3, 3, 5, 1, 3]));
  assert.deepEqual(mixed, { love: 100, skills: 0, world: 50, paid: 50 });
});

test('rejects missing, out-of-range and non-integer answers', () => {
  const ok = ans(Array(12).fill(3));
  assert.throws(() => scoreAnswers(questions, { ...ok, 12: undefined }));
  assert.throws(() => scoreAnswers(questions, { ...ok, 3: 6 }));
  assert.throws(() => scoreAnswers(questions, { ...ok, 3: 0 }));
  assert.throws(() => scoreAnswers(questions, { ...ok, 3: 2.5 }));
  assert.throws(() => scoreAnswers(questions, null));
});

test('the match formula follows the brief and is normalised to 0-100', () => {
  const swe = careers.find((c) => c.slug === 'software-engineer');
  const scores = { love: 80, skills: 60, world: 40, paid: 20 };
  const num = 0.25 * 80 * 85 + 0.30 * 60 * 95 + 0.20 * 40 * 80 + 0.25 * 20 * 95;
  const den = 0.25 * 85 + 0.30 * 95 + 0.20 * 80 + 0.25 * 95;
  assert.equal(careerMatchScore(scores, swe), Math.round((num / den) * 10) / 10);
  assert.equal(careerMatchScore({ love: 100, skills: 100, world: 100, paid: 100 }, swe), 100);
  assert.equal(careerMatchScore({ love: 0, skills: 0, world: 0, paid: 0 }, swe), 0);
});

test('the highest single dimension does not decide the careers', () => {
  // Love is the strongest dimension, yet a paid-heavy, low-love career can still outrank a love-only career.
  const scores = { love: 90, skills: 90, world: 90, paid: 90 };
  const r = matchCareers(scores, careers);
  assert.ok(r.length >= 3 && r.length <= 5);
  const perCat = {};
  for (const m of r) perCat[m.category] = (perCat[m.category] || 0) + 1;
  assert.ok(Object.values(perCat).every((n) => n <= 2));
  assert.equal(strongestDimension({ love: 70, skills: 70, world: 10, paid: 70 }), 'love');
  assert.deepEqual(developingDimensions({ love: 59.9, skills: 60, world: 10, paid: 30 }), ['world', 'paid', 'love']);
});

test('edited career weights change the result (admin-editable profiles)', () => {
  const scores = { love: 20, skills: 90, world: 20, paid: 90 };
  const edited = careers.map((c) => (c.slug === 'musician-artist' ? { ...c, love_w: 0, skills_w: 100, world_w: 0, paid_w: 100 } : c));
  const before = careerMatchScore(scores, careers.find((c) => c.slug === 'musician-artist'));
  const after = careerMatchScore(scores, edited.find((c) => c.slug === 'musician-artist'));
  assert.ok(after > before);
});

const steps = [
  { id: 'g1', career_id: null, band: 'school_junior', horizon: 'short', position: 1, text_key: 'g.1' },
  { id: 'g2', career_id: null, band: 'college_final', horizon: 'short', position: 1, text_key: 'g.2' },
  { id: 's1', career_id: 'c-swe', band: 'school_junior', horizon: 'short', position: 1, text_key: 's.1' },
  { id: 's2', career_id: 'c-swe', band: 'college_final', horizon: 'medium', position: 2, text_key: 's.2' },
];
test('roadmaps are stage specific and never cross bands', () => {
  const junior = pickRoadmap(steps, 'c-swe', 'school_junior');
  const final = pickRoadmap(steps, 'c-swe', 'college_final');
  assert.deepEqual(junior.short.map((s) => s.id), ['s1']);
  assert.deepEqual(final.medium.map((s) => s.id), ['s2']);
  assert.equal(final.short.length, 0, 'generic steps are replaced by the career-specific set for that band');
  const other = pickRoadmap(steps, 'c-other', 'school_junior');
  assert.deepEqual(other.short.map((s) => s.id), ['g1']);
  const none = pickRoadmap(steps, 'c-swe', 'postgraduate');
  assert.equal(none.short.length + none.medium.length + none.long.length, 0);
});
