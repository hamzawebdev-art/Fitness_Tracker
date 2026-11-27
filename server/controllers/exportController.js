const PDFDocument = require('pdfkit');
const Workout = require('../models/Workout');
const Meal = require('../models/Meal');
const Water = require('../models/Water');
const Progress = require('../models/Progress');
const Notification = require('../models/Notification');
const Follow = require('../models/Follow');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const { isDate, addDays, localDay, todayUTC } = require('../utils/dates');
const { buildStats } = require('../utils/analytics');
const { toCsv } = require('../utils/csv');
const { publicUser } = require('./authController');
const logger = require('../utils/logger');

const sendCsv = (res, name, csv) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.send(csv);
};
const parseRange = (q) => {
  const to = isDate(q.to) ? q.to : null;
  const from = isDate(q.from) ? q.from : null;
  return { from, to };
};
const dateFilter = ({ from, to }) => (from || to ? { date: { ...(from && { $gte: from }), ...(to && { $lte: to }) } } : {});
const stamp = () => todayUTC();

// GET /api/export/workouts.csv?from=&to=&tz=
exports.workoutsCsv = async (req, res, next) => {
  try {
    const { from, to } = parseRange(req.query);
    const tz = parseInt(req.query.tz) || 0;
    const q = { user: req.user._id };
    if (from || to) q.createdAt = { ...(from && { $gte: new Date(Date.parse(`${from}T00:00:00Z`) + tz * 60000) }), ...(to && { $lte: new Date(Date.parse(`${addDays(to, 1)}T00:00:00Z`) + tz * 60000 - 1) }) };
    const rows = await Workout.find(q).sort({ createdAt: -1 });
    logger.activity(req.user._id, 'EXPORT_WORKOUTS_CSV');
    sendCsv(res, `workouts-${stamp()}.csv`, toCsv(rows, [
      { header: 'Date', value: (w) => localDay(w.completedAt || w.createdAt, tz) },
      { header: 'Title', value: (w) => w.title },
      { header: 'Category', value: (w) => w.category },
      { header: 'Status', value: (w) => (w.completed ? 'Completed' : 'Pending') },
      { header: 'Planned day', value: (w) => w.dayOfWeek },
      { header: 'Exercises', value: (w) => w.exercises.map((e) => `${e.name} ${e.sets}x${e.reps}${e.weight ? ` @${e.weight}kg` : ''}`).join('; ') },
      { header: 'Tags', value: (w) => (w.tags || []).join(' ') },
      { header: 'Notes', value: (w) => w.notes },
    ]));
  } catch (err) { next(err); }
};

// GET /api/export/meals.csv?from=&to=
exports.mealsCsv = async (req, res, next) => {
  try {
    const rows = await Meal.find({ user: req.user._id, ...dateFilter(parseRange(req.query)) }).sort({ date: -1, createdAt: -1 });
    logger.activity(req.user._id, 'EXPORT_MEALS_CSV');
    sendCsv(res, `meals-${stamp()}.csv`, toCsv(rows, [
      { header: 'Date', value: (m) => m.date },
      { header: 'Meal', value: (m) => m.mealType },
      { header: 'Foods', value: (m) => m.items.map((i) => `${i.name} (${i.quantity} ${i.unit})`).join('; ') },
      { header: 'Calories (kcal)', value: (m) => m.totals?.calories },
      { header: 'Protein (g)', value: (m) => m.totals?.protein },
      { header: 'Carbs (g)', value: (m) => m.totals?.carbs },
      { header: 'Fat (g)', value: (m) => m.totals?.fat },
      { header: 'Notes', value: (m) => m.notes },
    ]));
  } catch (err) { next(err); }
};

// GET /api/export/progress.csv?from=&to=
exports.progressCsv = async (req, res, next) => {
  try {
    const rows = await Progress.find({ user: req.user._id, ...dateFilter(parseRange(req.query)) }).sort({ date: -1, createdAt: -1 });
    logger.activity(req.user._id, 'EXPORT_PROGRESS_CSV');
    sendCsv(res, `progress-${stamp()}.csv`, toCsv(rows, [
      { header: 'Date', value: (p) => p.date },
      { header: 'Weight (kg)', value: (p) => p.weight },
      { header: 'Body fat (%)', value: (p) => p.bodyFat },
      { header: 'Chest (cm)', value: (p) => p.measurements?.chest },
      { header: 'Waist (cm)', value: (p) => p.measurements?.waist },
      { header: 'Hips (cm)', value: (p) => p.measurements?.hips },
      { header: 'Arms (cm)', value: (p) => p.measurements?.arms },
      { header: 'Thighs (cm)', value: (p) => p.measurements?.thighs },
      { header: 'Performance', value: (p) => (p.performance || []).map((x) => `${x.name}: ${x.value}${x.unit ? ` ${x.unit}` : ''}`).join('; ') },
      { header: 'Notes', value: (p) => p.notes },
    ]));
  } catch (err) { next(err); }
};

// GET /api/export/my-data  -> everything we store about the user (privacy: right of access)
exports.myData = async (req, res, next) => {
  try {
    const uid = req.user._id;
    const [workouts, meals, progress, notifications, fRows, tickets, water] = await Promise.all([
      Workout.find({ user: uid }).lean(), Meal.find({ user: uid }).lean(), Progress.find({ user: uid }).lean(),
      Notification.find({ user: uid }).select('type title message read createdAt').lean(),
      Follow.find({ $or: [{ follower: uid }, { following: uid }] }).lean(),
      Ticket.find({ user: uid }).select('subject category status message rating replies.role replies.message replies.createdAt createdAt').lean(),
      Water.find({ user: uid }).select('date glasses').sort({ date: 1 }).lean(),
    ]);
    const others = await User.find({ _id: { $in: fRows.map((f) => (String(f.follower) === String(uid) ? f.following : f.follower)) } }).select('username').lean();
    const nameOf = new Map(others.map((o) => [String(o._id), o.username]));
    const social = { following: [], followers: [] };
    fRows.forEach((f) => { const mine = String(f.follower) === String(uid); const n = nameOf.get(String(mine ? f.following : f.follower)); if (n) social[mine ? 'following' : 'followers'].push(n); });
    logger.activity(uid, 'EXPORT_MY_DATA');
    res.setHeader('Content-Disposition', `attachment; filename="fittrack-my-data-${stamp()}.json"`);
    res.json({ exportedAt: new Date().toISOString(), profile: { ...publicUser(req.user), plan: req.user.plan || null, consentGiven: req.user.consentGiven, consentAt: req.user.consentAt }, workouts, meals, progress, water, notifications, social, tickets });
  } catch (err) { next(err); }
};

// ---------- PDF report ----------
const clean = (s) => String(s ?? '').replace(/[^\x20-\xFF]/g, '?'); // built-in PDF fonts are Latin-1 only
const ORANGE = '#e8500a', INK = '#14181f', MUTED = '#6b7280', LINE = '#e5e7eb';

// GET /api/export/report.pdf?from=&to=&tz=
exports.reportPdf = async (req, res, next) => {
  try {
    const today = isDate(req.query.today) ? req.query.today : todayUTC();
    let { from, to } = parseRange(req.query);
    to = to || today; from = from || addDays(to, -29);
    if (from > to) return res.status(400).json({ message: 'From date must be before To date' });
    if (Date.parse(to) - Date.parse(from) > 731 * 864e5) return res.status(400).json({ message: 'Report range is limited to 2 years' });
    const tz = parseInt(req.query.tz) || 0;
    const uid = req.user._id;

    const data = await buildStats({ uid, from, to, goals: req.user.goals, tz });
    const s = data.stats;
    const [workouts, weights] = await Promise.all([
      Workout.find({ user: uid, completed: true, completedAt: { $gte: new Date(Date.parse(`${from}T00:00:00Z`) + tz * 60000), $lte: new Date(Date.parse(`${addDays(to, 1)}T00:00:00Z`) + tz * 60000 - 1) } }).sort({ completedAt: -1 }).limit(40),
      Progress.find({ user: uid, date: { $gte: from, $lte: to } }).sort({ date: -1 }).limit(20),
    ]);

    const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true, info: { Title: 'FitTrack progress report', Author: 'FitTrack' } });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="fittrack-report-${from}_to_${to}.pdf"`);
    doc.pipe(res);

    const W = doc.page.width - 100;
    const ensure = (h) => { if (doc.y + h > doc.page.height - 60) doc.addPage(); };
    const h2 = (t) => { ensure(60); doc.moveDown(0.8).font('Helvetica-Bold').fontSize(13).fillColor(INK).text(t, 50, doc.y, { width: W }); doc.moveTo(50, doc.y + 2).lineTo(50 + W, doc.y + 2).strokeColor(LINE).stroke(); doc.moveDown(0.5); };
    const row = (cols, widths, { bold = false, color = INK } = {}) => {
      ensure(18);
      const y = doc.y; let x = 50;
      cols.forEach((c, i) => { doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).fillColor(color).text(clean(c), x, y, { width: widths[i] - 6, lineBreak: false, ellipsis: true }); x += widths[i]; });
      doc.x = 50; doc.y = y + 16;
    };

    // header
    doc.rect(0, 0, doc.page.width, 78).fill(ORANGE);
    doc.fillColor('#fff').font('Helvetica-Bold').fontSize(22).text('FitTrack', 50, 24);
    doc.font('Helvetica').fontSize(11).text('Progress report', 50, 50);
    doc.fontSize(10).text(clean(`${req.user.name} (@${req.user.username})`), 50, 28, { width: W, align: 'right' });
    doc.text(`${from}  to  ${to}`, 50, 46, { width: W, align: 'right' });
    doc.y = 100;

    h2('Summary');
    const gridW = W / 3;
    const uw = req.user.settings?.units?.weight === 'lb' ? 'lb' : 'kg';
    const ul = req.user.settings?.units?.length === 'in' ? 'in' : 'cm';
    const cw = (v) => (v == null ? v : uw === 'lb' ? Math.round(v * 2.20462 * 10) / 10 : v);
    const cl = (v) => (v == null ? v : ul === 'in' ? Math.round(v / 2.54 * 10) / 10 : v);
    const tiles = [
      ['Workouts completed', s.workoutsCompleted], ['Workouts per week', `${s.workoutsPerWeek} (goal ${s.weeklyGoal})`], ['Active days', `${s.activeDays} of ${s.days}`],
      ['Average calories', s.daysLogged ? `${s.avgCalories} kcal` : 'No meals logged'], ['Calorie goal', `${s.calorieGoal} kcal`], ['Days on target', s.daysLogged ? `${s.daysOnTarget} of ${s.daysLogged} (${s.adherence}%)` : '-'],
      ['Avg protein / carbs / fat', s.daysLogged ? `${s.avgProtein} / ${s.avgCarbs} / ${s.avgFat} g` : '-'], ['Longest streak', `${s.bestStreak} day${s.bestStreak === 1 ? '' : 's'}`],
      ['Weight change', s.weightChange === null ? '-' : `${s.weightChange > 0 ? '+' : ''}${cw(s.weightChange)} ${uw}`],
    ];
    const top = doc.y;
    tiles.forEach((t, i) => {
      const x = 50 + (i % 3) * gridW, y = top + Math.floor(i / 3) * 46;
      doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(clean(t[0]).toUpperCase(), x, y, { width: gridW - 10 });
      doc.font('Helvetica-Bold').fontSize(12).fillColor(INK).text(clean(t[1]), x, y + 13, { width: gridW - 10 });
    });
    doc.y = top + Math.ceil(tiles.length / 3) * 46;

    // nutrition per day (latest 31 days that have data)
    const dayRows = (data.grouped ? [] : data.daily).filter((d) => d.meals > 0).slice(-31).reverse();
    h2('Daily nutrition');
    if (!dayRows.length) doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(data.grouped ? 'Range is long - see the weekly chart in the app.' : 'No meals logged in this period.');
    else {
      const wd = [85, 80, 85, 80, 70, W - 400];
      row(['Date', 'Calories', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'Workouts'], wd, { bold: true, color: MUTED });
      dayRows.forEach((d) => row([d.date, d.calories, d.protein, d.carbs, d.fat, d.workouts], wd, { color: Math.abs(d.calories - s.calorieGoal) <= s.calorieGoal * 0.1 ? '#15803d' : INK }));
    }

    h2('Completed workouts');
    if (!workouts.length) doc.font('Helvetica').fontSize(10).fillColor(MUTED).text('No completed workouts in this period.');
    else {
      const wd = [80, W - 260, 90, 90];
      row(['Date', 'Workout', 'Category', 'Exercises'], wd, { bold: true, color: MUTED });
      workouts.forEach((w) => row([localDay(w.completedAt, tz), w.title, w.category, w.exercises.length], wd));
    }

    h2('Progress entries');
    if (!weights.length) doc.font('Helvetica').fontSize(10).fillColor(MUTED).text('No progress entries in this period.');
    else {
      const wd = [90, 90, 90, W - 270];
      row(['Date', `Weight (${uw})`, 'Body fat (%)', `Waist (${ul})`], wd, { bold: true, color: MUTED });
      weights.forEach((p) => row([p.date, cw(p.weight) ?? '-', p.bodyFat ?? '-', cl(p.measurements?.waist) ?? '-'], wd));
    }

    // page numbers
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(`Generated by FitTrack on ${todayUTC()}  -  Page ${i + 1} of ${range.count}`, 50, doc.page.height - 40, { width: W, align: 'center', lineBreak: false });
    }
    doc.end();
    logger.activity(uid, 'EXPORT_REPORT_PDF');
  } catch (err) { next(err); }
};
