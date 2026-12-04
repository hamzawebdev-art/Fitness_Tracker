# FitTrack - MERN Fitness Tracker (eProject)

A full-stack fitness tracker: plan workouts, log meals, track body progress, follow other members and get a personal daily plan. Includes an admin panel for users, support tickets, contact messages, announcements and a food library.

**Stack:** MongoDB (Atlas), Express, React 18 (Vite), Node.js, JWT, Cloudinary (profile pictures), Nodemailer (SMTP email)

**Live:** frontend https://fitness-tracker-three-alpha-27.vercel.app , backend https://fittrack-api-seven.vercel.app

## Features

**Members**
- Register / login (JWT, bcrypt, rate limiting, blocked-user check), profile with bio, age and picture, privacy consent
- **Workouts:** exercises with sets / reps / weight, categories, tags, weekly plan (Mon-Sun). Ticks reset every Monday; finished workouts stay in the history used by Analytics
- **Nutrition:** meal log with calories and macros against a daily goal. "Browse foods" list comes from the admin's Food Library
- **Progress:** weight, body fat, body measurements (chest, waist, hips, arms, thighs) and performance records, with charts
- **Analytics:** workouts this week, calories, weight trend, exercise progress, streaks
- **My Plan:** personal calories, macros and water target, one-click goals and weekly workouts
- **Water tracker:** human-body fill card with glasses and sound
- **People:** search members, follow / unfollow, public profiles
- **AI Coach (Gemini):** a floating chat bubble with voice input. The member just says what to do ("chest day complete kardo", "lunch mein 2 roti aur daal add kardo", "weight 72 kg hai") and the Coach does it: ticks workouts (with notification), logs meals and water, records progress, edits profile / goals and shows history. Profile, goal and progress changes wait for a Save confirmation; most actions have Undo. It can only touch the logged-in member's own data
- **Contact Support:** public form (no login) for blocked or locked-out users
- Notifications and reminders, Support tickets, CSV / PDF export, full data download, light / dark theme, units (kg / lb, cm / inch)

**Admin panel**
- Overview numbers, users (search, block, delete), support tickets (reply, status), Contact Support messages (resolve, unblock user), announcements
- **Food Library:** add / edit / delete foods with category, unit, calories and macros. Members see them in Browse foods
- **Admin Access:** the Main Admin invites a registered member by email, the member verifies a 6-digit OTP, then the Main Admin confirms and chooses which sections the new admin can open (Overview, Users, Tickets, Contact Support, Announcements, Food Library). Permissions are checked on the server and access can be removed at any time

**Quality**
- 164 automated API tests (Jest + supertest), logging (`server/logs`), DB backup script, responsive layout (phone, tablet, desktop)

## Setup

Requirements: Node.js 18+ and a MongoDB Atlas (or local MongoDB) connection string.

```bash
# 1) Backend
cd server
npm install
cp .env.example .env      # then fill in the values (see below)
npm run seed              # creates the admin account
npm run dev               # http://localhost:5000

# 2) Frontend (new terminal)
cd client
npm install
npm run dev               # http://localhost:5173
```

### Environment variables (`server/.env`)

| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | long random secret used to sign tokens |
| `CLIENT_URL` | allowed frontend origin(s), comma separated |
| `CLOUDINARY_URL` | optional, stores profile pictures on Cloudinary |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | AI Coach (Google Gemini key from aistudio.google.com/apikey, model defaults to gemini-2.5-flash). Server only, never in the client |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | email for admin invitations and OTP codes |
| `PORT` | API port (default 5000) |

The frontend reads `VITE_API_URL` (the backend address) when it is deployed on a different domain.
**Never commit `.env`.** Only `.env.example` is in the repository.

## Login

| Role | How |
|---|---|
| Main Admin | created by `npm run seed` (see the Developer Guide for the credentials) |
| Appointed admin | a member invited from Admin Access |
| Member | register from the Sign up page |

## Useful commands (server)

| Command | What it does |
|---|---|
| `npm run dev` | start API with auto restart |
| `npm start` | start API (production) |
| `npm run seed` | create the admin user |
| `npm test` | run all API tests |
| `npm run backup` | export every collection to `server/backups/<date>/` |

## Deployment

Two Vercel projects from one GitHub repository:
- **Frontend:** root directory `client` (build `npm run build`, output `dist`). `vercel.json` rewrites every route to `index.html`. Set `VITE_API_URL` to the backend address.
- **Backend:** root directory `server` (serverless entry `api/index.js`). Set the environment variables above and allow Vercel in MongoDB Atlas Network Access.

## Folder structure

```
fitness-tracker/
  server/   config, models, controllers, routes, middleware, utils, scripts, tests, data
  client/   src/pages (+ pages/admin), src/components, src/context, src/api
  docs/     screenshots
```

## Known limitations

- Discussion forum is not included; support-ticket replies arrive as notifications.
- Email addresses are checked for format only at registration (no email verification at sign up).
- Cross-browser testing was done mainly in Chromium; no formal penetration test.
- Free hosting sleeps when idle, so the first request after a pause can take about a minute.
