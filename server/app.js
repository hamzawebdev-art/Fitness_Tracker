const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.set('trust proxy', 1); // behind Vercel / Render proxies: use the real client IP (rate limiting)

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
// CLIENT_URL can hold several allowed sites separated by commas (for example the Vercel link and localhost)
app.use(cors({ origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((x) => x.trim().replace(/\/$/, '')).filter(Boolean) }));
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date() }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/workouts', require('./routes/workouts'));
app.use('/api/foods', require('./routes/foods'));
app.use('/api/meals', require('./routes/meals'));
app.use('/api/progress', require('./routes/progress'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/plan', require('./routes/plan'));
app.use('/api/water', require('./routes/water'));
app.use('/api/contact', require('./routes/contact'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/export', require('./routes/export'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/people', require('./routes/people'));
app.use('/api/support', require('./routes/support'));
app.use('/api/coach', require('./routes/coach'));
app.use('/api/admin-invite', require('./routes/adminInvite'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/announcements', require('./routes/announcements'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
