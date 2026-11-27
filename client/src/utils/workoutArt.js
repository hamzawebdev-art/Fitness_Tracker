// Picks a picture for a workout from its title, tags, exercises and category.
// Pictures live in /public/workout-art/<key>.svg. To use a real photo instead, drop <key>.jpg in the same folder - it is used automatically.
const RULES = [
  ['rest', /rest|walk|recovery|off day/],
  ['yoga', /yoga|stretch|flexib|mobility|pilates|foam/],
  ['hiit', /hiit|burpee|interval|tabata|crossfit/],
  ['cardio', /cardio|run|treadmill|cycl|bike|jump rope|rowing machine|swim|sport|football|cricket/],
  ['legs', /leg|squat|lunge|calf|glute|quad|hamstring/],
  ['back', /back|pull|row|deadlift|lat |lats|bicep|curl/],
  ['shoulders', /shoulder|overhead|lateral|delt|shrug/],
  ['chest', /chest|bench|fly|push-?up|pec/],
  ['arms', /arm|tricep/],
  ['core', /\babs?\b|core|plank|crunch|sit-?up/],
];
const BY_CAT = { strength: 'default', cardio: 'cardio', flexibility: 'yoga', hiit: 'hiit', sports: 'cardio', other: 'default' };

export const ART_LABEL = { default: 'Strength', chest: 'Chest', legs: 'Legs', back: 'Back', shoulders: 'Shoulders', arms: 'Arms', core: 'Core', cardio: 'Cardio', hiit: 'HIIT', yoga: 'Flexibility', rest: 'Rest' };

export function artKey({ title = '', tags = [], category = 'strength', exercises = [] } = {}) {
  const text = `${title} ${(tags || []).join(' ')}`.toLowerCase();
  for (const [k, re] of RULES) if (re.test(text)) return k;
  const ex = (exercises || []).map((e) => e.name).join(' ').toLowerCase();
  for (const [k, re] of RULES) if (re.test(ex)) return k;
  return BY_CAT[category] || 'default';
}
export const artStyle = (k) => ({ '--art': `url(/workout-art/${k}.jpg), url(/workout-art/${k}.svg)` });
