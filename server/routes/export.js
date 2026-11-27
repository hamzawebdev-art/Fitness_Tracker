const router = require('express').Router();
const c = require('../controllers/exportController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/workouts.csv', c.workoutsCsv);
router.get('/meals.csv', c.mealsCsv);
router.get('/progress.csv', c.progressCsv);
router.get('/report.pdf', c.reportPdf);
router.get('/my-data', c.myData);

module.exports = router;
