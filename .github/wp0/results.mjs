import { expected, KnownSymptom } from './expected.mjs';

export function classify(id, error) {
  if (error === undefined) return expected.has(id) ? 'review' : 'pass';
  if (error instanceof KnownSymptom && expected.get(id)?.symptom === error.message) return 'expected';
  return 'fail';
}

export function complete(counts) {
  return counts.fail === 0 && counts.missing === 0 && counts.review === 0 && counts.pass + counts.expected > 0;
}
