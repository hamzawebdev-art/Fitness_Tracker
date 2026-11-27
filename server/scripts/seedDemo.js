// Adds demo data (meals, workouts, progress) to one user so you can see dashboard & charts quickly.
//   node scripts/seedDemo.js your@email.com          -> add demo data
//   node scripts/seedDemo.js your@email.com --clear  -> remove only the demo data again
// Everything created here has the note "Demo", so --clear never touches your own entries.
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Meal = require('../models/Meal');
const Workout = require('../models/Workout');
const Progress = require('../models/Progress');

const TAG = 'Demo';
const pad = (n) => String(n).padStart(2, '0');
const dayStr = (off) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const noon = (off) => { const d = new Date(); d.setDate(d.getDate() + off); d.setHours(12, 0, 0, 0); return d; };
const it = (name, calories, protein, carbs, fat, quantity = 1, unit = 'serving') => ({ name, quantity, unit, calories, protein, carbs, fat });

// today: 4 meals = about 2,080 kcal
const today = [
  ['breakfast', [it('Omelette (2 eggs)', 190, 13, 1, 15), it('Roti / Chapati', 100, 3, 18, 2, 1, 'pc'), it('Tea with milk & sugar', 60, 1.5, 9, 2, 1, 'cup')]],
  ['lunch', [it('Chicken biryani', 480, 24, 58, 15, 1, 'plate'), it('Salad (mixed)', 60, 2, 10, 1, 1, 'bowl'), it('Yogurt (plain)', 150, 8.5, 11, 8, 1, 'cup')]],
  ['snack', [it('Banana', 105, 1.3, 27, 0.4, 1, 'pc'), it('Almonds', 175, 6, 6, 15, 1, '30 g')]],
  ['dinner', [it('Chicken breast (grilled)', 330, 62, 0, 7.2, 2, '100 g'), it('Roti / Chapati', 200, 6, 36, 4, 2, 'pc'), it('Daal (cooked)', 230, 18, 40, 1, 1, 'cup')]],
];
// previous days: [breakfast kcal, lunch kcal, dinner kcal]  (day -2 is over the 2,200 goal -> red bar)
const past = { '-1': [400, 900, 600], '-2': [200, 1300, 850], '-3': [350, 800, 900], '-4': [300, 700, 750], '-5': [450, 950, 850], '-6': [350, 900, 850] };
const pastNames = { breakfast: 'Paratha & chai', lunch: 'Chicken biryani', dinner: 'Daal, roti & curry' };

const workouts = [
  ['Chest & Triceps', 'strength', 'monday', ['push', 'gym'], [['Bench Press', 4, 8, 60], ['Incline Dumbbell Press', 3, 10, 22], ['Chest Fly', 3, 12, 15], ['Tricep Pushdown', 3, 12, 25], ['Push-ups', 3, 15, 0]]],
  ['Back & Biceps', 'strength', 'tuesday', ['pull', 'gym'], [['Deadlift', 4, 6, 80], ['Lat Pulldown', 4, 10, 45], ['Seated Cable Row', 3, 12, 40], ['Barbell Curl', 3, 10, 20], ['Hammer Curl', 3, 12, 10]]],
  ['Legs', 'strength', 'wednesday', ['legs', 'gym'], [['Squat', 4, 8, 70], ['Leg Press', 3, 12, 100], ['Romanian Deadlift', 3, 10, 50], ['Leg Curl', 3, 12, 30], ['Calf Raise', 4, 15, 40]]],
  ['Shoulders & Abs', 'strength', 'thursday', ['shoulders', 'abs'], [['Overhead Press', 4, 8, 35], ['Lateral Raise', 3, 15, 8], ['Face Pull', 3, 15, 20], ['Plank', 3, 1, 0, '60 second hold'], ['Hanging Leg Raise', 3, 12, 0]]],
  ['Cardio & HIIT', 'hiit', 'friday', ['cardio', 'hiit'], [['Treadmill Run', 1, 1, 0, '5 km, 30 minutes'], ['Burpees', 4, 12, 0], ['Jump Rope', 4, 1, 0, '1 minute rounds'], ['Mountain Climbers', 3, 30, 0]]],
  ['Yoga & Mobility', 'flexibility', 'saturday', ['yoga', 'recovery'], [['Sun Salutation', 3, 10, 0], ['Hip Opener Stretch', 3, 1, 0, '45 second hold'], ['Hamstring Stretch', 3, 1, 0, '45 second hold'], ['Foam Rolling', 1, 1, 0, '10 minutes']]],
];
const weights = [82, 81.2, 80.5, 79.4, 78.8, 77.9, 77.2];

(async () => {
  const email = (process.argv[2] || '').toLowerCase();
  const clear = process.argv.includes('--clear');
  if (!email || email.startsWith('--')) { console.log('Usage: node scripts/seedDemo.js your@email.com [--clear]'); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOne({ email });
  if (!user) { console.log(`No user with email ${email}. Sign up in the app first, then run this again.`); await mongoose.disconnect(); process.exit(1); }

  const del = async () => {
    const a = await Meal.deleteMany({ user: user._id, notes: TAG });
    const b = await Workout.deleteMany({ user: user._id, notes: TAG });
    const c = await Progress.deleteMany({ user: user._id, notes: TAG });
    return `${a.deletedCount} meals, ${b.deletedCount} workouts, ${c.deletedCount} progress entries`;
  };
  if (clear) { console.log('Removed demo data:', await del()); await mongoose.disconnect(); return; }
  if (await Meal.countDocuments({ user: user._id, notes: TAG })) { console.log('Demo data already exists for this user. Run with --clear first to remove it.'); await mongoose.disconnect(); return; }

  for (const [mealType, items] of today) await Meal.create({ user: user._id, date: dayStr(0), mealType, items, notes: TAG });
  for (const [off, k] of Object.entries(past)) {
    for (const [i, mealType] of ['breakfast', 'lunch', 'dinner'].entries())
      await Meal.create({ user: user._id, date: dayStr(Number(off)), mealType, notes: TAG, items: [it(pastNames[mealType], k[i], Math.round(k[i] / 18), Math.round(k[i] / 9), Math.round(k[i] / 35))] });
  }
  for (const [i, [title, category, dayOfWeek, tags, ex]] of workouts.entries()) {
    const done = i < 5; // first 5 completed on the last 5 days, the 6th stays pending
    await Workout.create({
      user: user._id, title, category, dayOfWeek, tags, notes: TAG,
      exercises: ex.map(([name, sets, reps, weight, notes]) => ({ name, sets, reps, weight, notes: notes || '' })),
      completed: done, completedAt: done ? noon(i - 5) : undefined, scheduledDate: noon(i - 5),
    });
  }
  for (let i = 0; i < 7; i++) {
    await Progress.create({
      user: user._id, date: dayStr(i * 4 - 24), weight: weights[i], bodyFat: Math.round((22 - i * 0.5) * 10) / 10, notes: TAG,
      measurements: { chest: Math.round((100 + i * 0.4) * 10) / 10, waist: 94 - i, arms: Math.round((33 + i * 0.3) * 10) / 10 },
      performance: [{ name: '5K run time', value: Math.round((31 - i * 0.8) * 10) / 10, unit: 'min' }, { name: 'Bench press 1RM', value: 60 + i * 2.5, unit: 'kg' }],
    });
  }
  if (!user.goals.targetWeight) { user.goals.targetWeight = 72; }
  user.goals.weeklyWorkouts = user.goals.weeklyWorkouts || 4;
  await user.save();
  console.log(`Done! Added demo data for ${email}: 22 meals, 6 workouts, 7 progress entries.`);
  console.log('Open the Dashboard. To remove it later: node scripts/seedDemo.js ' + email + ' --clear');
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
