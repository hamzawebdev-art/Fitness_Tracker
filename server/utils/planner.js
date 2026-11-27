// Smart Plan: calories to eat, calories to burn, macros and a weekly workout schedule.
// Uses the Mifflin-St Jeor equation for BMR and standard activity multipliers.
// These are ESTIMATES for healthy adults, not medical advice.

const ACTIVITY = {
  sedentary: { mult: 1.2, label: 'Little or no exercise (desk job)' },
  light: { mult: 1.375, label: 'Light: workout 1-3 days a week' },
  moderate: { mult: 1.55, label: 'Moderate: workout 3-5 days a week' },
  active: { mult: 1.725, label: 'Very active: hard workout 6-7 days a week' },
};
// kg per week
const PACE = { lose: { slow: 0.25, steady: 0.5, fast: 0.75 }, gain: { slow: 0.15, steady: 0.25, fast: 0.4 } };
const KCAL_PER_KG = 7700;
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const r0 = Math.round;
const r1 = (n) => Math.round(n * 10) / 10;

const bmiCategory = (b) => (b < 18.5 ? 'underweight' : b < 25 ? 'normal' : b < 30 ? 'overweight' : 'obese');

const calcBmr = ({ gender, weight, height, age }) => {
  const base = 10 * weight + 6.25 * height - 5 * age;
  return gender === 'male' ? base + 5 : gender === 'female' ? base - 161 : base - 78; // 'other' = average of both
};

// ---------------------------------------------------------------- validation
const oneOf = (v, list) => list.includes(v);
const inRange = (v, min, max) => typeof v === 'number' && !Number.isNaN(v) && v >= min && v <= max;

function validatePlanInput(b = {}) {
  const v = {
    gender: b.gender, age: Number(b.age), height: Number(b.height), weight: Number(b.weight), targetWeight: Number(b.targetWeight),
    activity: b.activity, pace: b.pace || 'steady', daysPerWeek: Number(b.daysPerWeek),
    experience: b.experience, place: b.place,
  };
  if (!oneOf(v.gender, ['male', 'female', 'other'])) return { error: 'Please choose gender' };
  if (!inRange(v.age, 14, 90)) return { error: 'Age must be between 14 and 90' };
  if (!inRange(v.height, 120, 230)) return { error: 'Height must be between 120 and 230 cm' };
  if (!inRange(v.weight, 30, 300)) return { error: 'Weight must be between 30 and 300 kg' };
  if (!inRange(v.targetWeight, 30, 300)) return { error: 'Target weight must be between 30 and 300 kg' };
  if (!ACTIVITY[v.activity]) return { error: 'Please choose your activity level' };
  if (!oneOf(v.pace, ['slow', 'steady', 'fast'])) return { error: 'Invalid pace' };
  if (!Number.isInteger(v.daysPerWeek) || v.daysPerWeek < 3 || v.daysPerWeek > 6) return { error: 'Workout days must be between 3 and 6' };
  if (!oneOf(v.experience, ['beginner', 'intermediate'])) return { error: 'Please choose your experience level' };
  if (!oneOf(v.place, ['gym', 'home'])) return { error: 'Please choose gym or home' };
  return { value: v };
}

// ------------------------------------------------------------ workout library
// [name, reps, note?]
const HOLD = '30-45 sec hold';
const EX = {
  gym: {
    push: [['Bench Press', 8], ['Overhead Press', 8], ['Incline Dumbbell Press', 10], ['Lateral Raise', 15], ['Tricep Pushdown', 12]],
    pull: [['Lat Pulldown', 10], ['Seated Cable Row', 10], ['Romanian Deadlift', 8], ['Face Pull', 15], ['Dumbbell Curl', 12]],
    legs: [['Squat', 8], ['Leg Press', 12], ['Romanian Deadlift', 10], ['Leg Curl', 12], ['Calf Raise', 15]],
    upper: [['Bench Press', 8], ['Seated Cable Row', 10], ['Overhead Press', 10], ['Lat Pulldown', 10], ['Dumbbell Curl', 12]],
    lower: [['Squat', 8], ['Romanian Deadlift', 10], ['Leg Press', 12], ['Walking Lunges', 12], ['Calf Raise', 15]],
    full1: [['Squat', 8], ['Bench Press', 8], ['Seated Cable Row', 10], ['Plank', 1, HOLD]],
    full2: [['Romanian Deadlift', 8], ['Overhead Press', 8], ['Lat Pulldown', 10], ['Walking Lunges', 12], ['Plank', 1, HOLD]],
    full3: [['Leg Press', 12], ['Incline Dumbbell Press', 10], ['Dumbbell Row', 10], ['Lateral Raise', 15], ['Hanging Knee Raise', 12]],
  },
  home: {
    push: [['Push-ups', 12], ['Pike Push-ups', 8], ['Chair Dips', 10], ['Plank Shoulder Taps', 20], ['Diamond Push-ups', 8]],
    pull: [['Backpack Row', 12], ['Superman', 12], ['Reverse Snow Angels', 15], ['Backpack Bicep Curl', 12], ['Towel Row', 10]],
    legs: [['Bodyweight Squat', 20], ['Reverse Lunge', 12], ['Glute Bridge', 15], ['Wall Sit', 1, HOLD], ['Calf Raise', 20]],
    upper: [['Push-ups', 12], ['Pike Push-ups', 8], ['Superman', 12], ['Chair Dips', 10], ['Plank', 1, HOLD]],
    lower: [['Bodyweight Squat', 20], ['Reverse Lunge', 12], ['Glute Bridge', 15], ['Split Squat (chair)', 10], ['Calf Raise', 20]],
    full1: [['Bodyweight Squat', 20], ['Push-ups', 12], ['Glute Bridge', 15], ['Plank', 1, HOLD], ['Mountain Climbers', 30]],
    full2: [['Reverse Lunge', 12], ['Pike Push-ups', 8], ['Superman', 12], ['Chair Dips', 10], ['Plank Shoulder Taps', 20]],
    full3: [['Squat Jumps', 12], ['Push-ups', 12], ['Backpack Row', 12], ['Glute Bridge', 15], ['Bicycle Crunch', 20]],
  },
};
const TITLES = {
  push: 'Push: Chest, Shoulders & Triceps', pull: 'Pull: Back & Biceps', legs: 'Legs & Glutes', upper: 'Upper Body', lower: 'Lower Body',
  full1: 'Full Body A', full2: 'Full Body B', full3: 'Full Body C',
};
const MET = { strength: 5.0, walk: 4.3, jog: 8.3, hiit: 8.0, rest: 3.5 };
// extra calories above resting (net) = (MET - 1) x kg x hours
const netKcal = (met, kg, minutes) => r0((met - 1) * kg * (minutes / 60));

function strengthDay(day, key, i) {
  const minutes = i.experience === 'beginner' ? 45 : 60;
  const sets = i.experience === 'beginner' ? 3 : 4;
  return {
    day, type: 'strength', title: TITLES[key], category: 'strength', minutes, kcal: netKcal(MET.strength, i.weight, minutes),
    exercises: EX[i.place][key].map(([name, reps, notes]) => ({ name, sets: reps === 1 ? 3 : sets, reps, weight: 0, notes: notes || '' })),
  };
}
function cardioDay(day, kind, i) {
  if (kind === 'hiit') {
    return {
      day, type: 'cardio', title: 'HIIT Intervals', category: 'hiit', minutes: 20, kcal: netKcal(MET.hiit, i.weight, 20),
      exercises: [['Jumping Jacks', 30], ['Burpees', 10], ['Mountain Climbers', 30], ['High Knees', 30]].map(([name, reps]) => ({ name, sets: 3, reps, weight: 0, notes: 'rest 30s' })),
    };
  }
  const walk = kind === 'walk';
  const minutes = walk ? (i.experience === 'beginner' ? 40 : 45) : 30;
  return {
    day, type: 'cardio', title: walk ? 'Brisk Walk' : 'Easy Jog', category: 'cardio', minutes, kcal: netKcal(walk ? MET.walk : MET.jog, i.weight, minutes),
    exercises: [{ name: walk ? 'Brisk walk' : 'Easy jog', sets: 1, reps: 1, weight: 0, notes: `${minutes} minutes, steady pace` }],
  };
}
const restDay = (day, i) => ({
  day, type: 'rest', title: 'Rest & Recovery', category: 'flexibility', minutes: 0, kcal: 0,
  note: 'Full rest, or a light 20-30 minute walk and some stretching.', exercises: [],
});

function buildSchedule(i, goal) {
  const n = i.daysPerWeek;
  const cardioA = i.experience === 'beginner' ? 'walk' : 'jog';
  const cardioB = goal === 'lose' && i.experience === 'intermediate' ? 'hiit' : 'walk';
  // gain: keep cardio to one gentle session so extra calories go to muscle
  const c = (slot, day) => (goal === 'gain' && slot > 0 ? restDay(day, i) : cardioDay(day, slot === 0 ? cardioA : cardioB, i));
  const S = (day, key) => strengthDay(day, key, i);
  const [mo, tu, we, th, fr, sa, su] = DAYS;
  const layouts = {
    3: [S(mo, 'full1'), c(0, tu), S(we, 'full2'), restDay(th, i), S(fr, 'full3'), c(1, sa), restDay(su, i)],
    4: [S(mo, 'upper'), S(tu, 'lower'), goal === 'lose' ? cardioDay(we, 'walk', i) : restDay(we, i), S(th, 'upper'), S(fr, 'lower'), c(1, sa), restDay(su, i)],
    5: [S(mo, 'push'), S(tu, 'pull'), S(we, 'legs'), c(0, th), S(fr, 'upper'), S(sa, 'lower'), restDay(su, i)],
    6: [S(mo, 'push'), S(tu, 'pull'), S(we, 'legs'), S(th, 'push'), S(fr, 'pull'), S(sa, 'legs'), restDay(su, i)], // 6 lifting days: Sunday is always a full rest day
  };
  return layouts[n];
}

// ------------------------------------------------------------------ main
function computePlan(input) {
  const i = { ...input };
  const warnings = [];
  const hM = i.height / 100;
  const bmi = r1(i.weight / (hM * hM));
  const minHealthy = 18.5 * hM * hM;

  // never plan towards an underweight target
  let target = i.targetWeight;
  if (target < minHealthy) {
    target = r1(Math.min(i.weight, minHealthy));
    warnings.push(`Your target weight is below a healthy BMI (18.5) for your height, so the plan uses ${target} kg instead. Please talk to a doctor before going lower.`);
  }
  const diff = target - i.weight;
  let goal = Math.abs(diff) <= 0.5 ? 'maintain' : diff < 0 ? 'lose' : 'gain';

  if (i.age < 18 && goal !== 'maintain') {
    goal = 'maintain';
    warnings.push('You are under 18, so this plan keeps your calories at maintenance. Growing bodies should not diet - please ask a doctor or parent before changing your weight.');
  }
  if (i.experience === 'beginner' && i.daysPerWeek > 4) {
    i.daysPerWeek = 4;
    warnings.push('As a beginner the plan uses 4 workout days a week. Build up slowly to avoid injury, then move to 5-6 days.');
  }

  const bmr = calcBmr(i);
  const tdee = bmr * ACTIVITY[i.activity].mult;
  let intake = tdee, foodCut = 0, extraBurn = 0, ratePerWeek = 0;

  if (goal === 'lose') {
    const want = Math.min(PACE.lose[i.pace], i.weight * 0.01); // never more than 1% of body weight a week
    const daily = (want * KCAL_PER_KG) / 7;
    foodCut = r0(daily * 0.7);
    extraBurn = r0(daily * 0.3);
    const floor = i.gender === 'male' ? 1500 : i.gender === 'female' ? 1200 : 1350;
    intake = Math.min(Math.max(floor, tdee - foodCut), tdee);
    foodCut = r0(tdee - intake);
    ratePerWeek = r1((((tdee - intake) + extraBurn) * 7) / KCAL_PER_KG);
    if (ratePerWeek < want * 0.9) warnings.push(`Eating less would be unsafe for you, so the pace was lowered to about ${ratePerWeek} kg per week.`);
  } else if (goal === 'gain') {
    const surplus = r0((PACE.gain[i.pace] * KCAL_PER_KG) / 7);
    intake = tdee + surplus;
    foodCut = -surplus;
    ratePerWeek = r1(PACE.gain[i.pace]);
  }
  intake = r0(intake);
  const weeks = ratePerWeek > 0 ? Math.max(1, Math.ceil(Math.abs(diff) / ratePerWeek)) : 0;

  // macros: protein by body weight (capped), fat 25% of calories, carbs = the rest
  const perKg = goal === 'lose' ? 2.0 : goal === 'gain' ? 1.8 : 1.6;
  const protein = r0(Math.min(perKg * i.weight, (intake * 0.35) / 4));
  const fat = r0((intake * 0.25) / 9);
  const carbs = Math.max(0, r0((intake - protein * 4 - fat * 9) / 4));
  const water = r1(Math.max(2, i.weight * 0.035));

  const schedule = buildSchedule(i, goal);
  const sessions = schedule.filter((d) => d.type !== 'rest').length;
  const planWeekly = schedule.reduce((a, d) => a + d.kcal, 0);

  return {
    inputs: i,
    goal,
    bmi: { current: bmi, category: bmiCategory(bmi), target: r1(target / (hM * hM)), targetCategory: bmiCategory(target / (hM * hM)) },
    targetWeight: r1(target),
    bmr: r0(bmr),
    maintenance: r0(tdee),
    intake,
    change: { foodCut, extraBurn, perDay: r0(foodCut > 0 ? foodCut + extraBurn : foodCut), ratePerWeek, weeks },
    macros: { protein, carbs, fat },
    water,
    burn: {
      dailyExtra: extraBurn, weeklyExtra: extraBurn * 7, planWeekly, planDaily: r0(planWeekly / 7), sessions,
      // if the schedule burns less than the target, how many extra walking minutes per day close the gap
      extraWalkMinutes: extraBurn * 7 > planWeekly
        ? Math.ceil((extraBurn * 7 - planWeekly) / 7 / (((MET.walk - 1) * i.weight) / 60))
        : 0,
    },
    schedule,
    warnings,
  };
}

module.exports = { computePlan, validatePlanInput, ACTIVITY, DAYS };
