# FitTrack - MERN Fitness Tracker (eProject)

Stack: **MongoDB, Express, React (Vite), Node.js**

## Phase 1 - DONE
- User registration (name, unique username, email, password, profile picture, privacy consent)
- Secure login (JWT, bcrypt password hashing, rate limiting, blocked-user check)
- User / Admin roles (admin is created by seed script, never from the public form)
- Profile view + update, picture upload, change password
- Workouts: create / edit / delete, exercises (name, sets, reps, weight, notes), category, tags,
  day of week, "Complete" toggle, search / filter / sort / pagination
- Authorization: a user can only access their own workouts
- Logging: `server/logs/` (app.log, error.log, activity.log)
- DB backup script, responsive layout (mobile / tablet / desktop), light/dark theme toggle
- 16 automated API tests

## Setup
Requirements: Node.js 18+ and MongoDB running locally (or a MongoDB Atlas URI).

```bash
# 1) Backend
cd server
npm install
# .env is already created (copy of .env.example) - edit MONGO_URI / JWT_SECRET if needed
npm run seed        # creates the admin account
npm run dev         # http://localhost:5000

# 2) Frontend (new terminal)
cd client
npm install
npm run dev         # http://localhost:5173
```

## Login credentials
| Role  | Username / Email  | Password     |
|-------|-------------------|--------------|
| Admin | admin@fitness.com | Admin@12345  |
| User  | register from the Sign up page | - |

## Useful commands (server)
| Command | What it does |
|---|---|
| `npm run seed` | create admin user |
| `npm test` | run API tests (uses in-memory MongoDB; or set `TEST_MONGO_URI`) |
| `npm run backup` | export all collections to `server/backups/<date>/` |

## API (Phase 1)
| Method | Endpoint | Description |
|---|---|---|
| POST | /api/auth/register | register (multipart, optional profilePicture) |
| POST | /api/auth/login | login with username or email |
| GET  | /api/auth/me | current user |
| PUT  | /api/users/profile | update profile (+ picture) |
| PUT  | /api/users/password | change password |
| GET/POST | /api/workouts | list (search, category, tag, completed, sort, page) / create |
| GET/PUT/DELETE | /api/workouts/:id | single workout |
| PATCH | /api/workouts/:id/complete | toggle completed |

## Folder structure
```
fitness-tracker/
  server/  config, models, controllers, routes, middleware, utils, scripts, tests
  client/  src/pages, src/components, src/context, src/api
  docs/    screenshots-phase1 (use for Status Report 1)
```

## Next phases
2. Nutrition, Progress (+goals), real dashboard with charts, search for nutrition
3. Analytics, notifications & reminders, settings, find users / follow, PDF/CSV export
4. Support tickets, admin dashboard, tests, accessibility, polish
5. Documentation, video, DB backup, final ZIP
