# EMS — Education Management System (Backend)

REST API for **EMS**, a management platform for tutoring centres and schools. Course owners,
teachers, students and parents share one system for classes, timetables, attendance, homework,
exams, grades and communication.

## Features

- **Roles** – `SUPER_ADMIN`, `COURSE` (a tutoring centre or school), `TEACHER`, `STUDENT` and
  `PARENT`, with role-based access on every endpoint.
- **Authentication** – JWT access tokens with refresh tokens, sessions (log out one or all devices),
  forgot/reset password, profile and avatar. Course and teacher accounts created by an admin get a
  temporary password (random unless the admin sets one, returned once) that must be changed at the
  first sign-in; until then only `me`, `change-password` and `logout` are allowed.
- **Organisation** – courses (organisations), subjects, classes, teachers, students (with class
  history) and parents linked to their children.
- **Timetable** – lessons, cancellations, reschedules and make-up options.
- **Attendance** – attendance records and session notes.
- **Question banks** – shareable banks with tags and eight question types (multiple choice,
  multi-select, true/false, fill in the blank, short answer, essay, matching, ordering).
- **Exams** – create, publish, assign to classes or students, take, grade and retry (same or new
  version), with per-class analytics.
- **Homework** – assignments and submissions.
- **Materials** – learning materials by category, with file uploads to Cloudflare R2.
- **Gradebook and reports** – gradebook settings, syllabus sections and monthly reports.
- **Messaging** – conversations with real-time delivery over WebSockets (Socket.IO).
- **Meetings and permissions** – parent–teacher meeting slots and absence permission requests.
- **Notifications** – in-app notifications, including daily reminders of upcoming exam deadlines.
- **Admin** – platform administration, per-course module switches, course statistics and an audit
  log.
- **API docs** – Swagger UI at `/api/docs`.

## Tech stack

- [NestJS 11](https://nestjs.com/), TypeScript
- PostgreSQL with [TypeORM](https://typeorm.io/) (snake_case naming strategy)
- Passport JWT, bcrypt, class-validator, `@nestjs/schedule`
- Socket.IO
- Cloudflare R2 through the AWS S3 SDK
- Swagger (OpenAPI)

## Getting started

Requirements: Node.js 20+, npm, Docker (for PostgreSQL).

```bash
cp .env.example .env     # set JWT_SECRET; R2 settings are needed only for file uploads
docker compose up -d     # PostgreSQL on localhost:5432
npm install
npm run start:dev        # http://localhost:3000/api/v1, Swagger at /api/docs
```

The schema is created automatically by TypeORM (`synchronize: true` in `src/app.module.ts`); turn
that off and use migrations before running in production. The database starts empty: create the
first `SUPER_ADMIN` user directly in the `users` table, with a bcrypt-hashed password.

## Configuration

See [`.env.example`](.env.example).

| Variable | Description |
|----------|-------------|
| `PORT` | HTTP port (default `3000`) |
| `FRONTEND_URL` | Allowed CORS origin |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` | PostgreSQL connection |
| `DB_SSL` | SSL to PostgreSQL is on unless this is `false` |
| `JWT_SECRET` | Required. Secret used to sign access tokens |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime (default `7d`) |
| `R2_*` | Cloudflare R2 account, keys, bucket and public URL for uploads |

## Scripts

| Command | Description |
|---------|-------------|
| `npm run start:dev` | Start in watch mode |
| `npm run build` | Compile to `dist/` |
| `npm test` | Unit tests (Jest) |
| `npm run sync:types` | Copy shared types to a sibling frontend checkout |

## License

[MIT](LICENSE)
