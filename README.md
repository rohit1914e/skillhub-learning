<div align="center">

# SkillHub

**A learning platform where instructors build courses from video, reading and quiz lessons, and students earn certificates that anyone can verify.**

Quizzes are scored on the server, video progress is credited from server time, and instructors get analytics computed from real enrolments and attempts.

[![CI](https://github.com/rohit1914e/skillhub-learning/actions/workflows/ci.yml/badge.svg)](https://github.com/rohit1914e/skillhub-learning/actions/workflows/ci.yml)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-336791?logo=postgresql&logoColor=white)

<img src="docs/screenshots/player.png" alt="The course player with the lesson path on the left and a video lesson" width="900" />

</div>

## What it does

- **Instructors** create courses with sections and lessons (video, reading, quiz), reorder them, and publish only when the course is complete (every video uploaded, every quiz has a correct answer). Videos upload straight to S3-compatible storage with a presigned URL.
- **Students** browse a catalog, enrol, and learn in a player with a lesson path, notes, and resume where they left off.
- **Quizzes** support single and multiple answer questions, a pass mark, an attempt limit and explanations. Correct answers never reach the browser before submission.
- **Video progress** is credited from heartbeats measured on the server clock, so skipping ahead does not count. A lesson completes at 90% watched.
- **Certificates** are issued only when every required lesson is done and every quiz is passed. Each has a public verification page and a PDF.
- **Reviews** are limited to enrolled students, one per student.
- **Instructor analytics:** enrolments and completions by week, a completion funnel, quiz pass rates and first-try scores, where students stop, and reviews. Every figure is computed when the page loads.

| Catalog | Course page |
| --- | --- |
| <img src="docs/screenshots/catalog.png" alt="Course catalog" /> | <img src="docs/screenshots/course.png" alt="A course with reviews and the lesson path" /> |
| **Course builder** | **Analytics** |
| <img src="docs/screenshots/builder.png" alt="Curriculum builder" /> | <img src="docs/screenshots/analytics.png" alt="Instructor analytics" /> |
| **Certificate** | **My learning** |
| <img src="docs/screenshots/certificate.png" alt="Verifiable certificate" /> | <img src="docs/screenshots/learning.png" alt="Student dashboard" /> |

## Security

- bcrypt passwords; sessions are random tokens in `HttpOnly` cookies with only hashes stored.
- Course and lesson access is checked on the server for every page, action and route. A course you do not teach is a 404.
- Video is streamed through a route that checks enrolment first, then redirects to a short-lived presigned URL.
- Cross-site writes are rejected, security headers and a CSP are set, and rate limits are stored in PostgreSQL.

## Getting started

Requires Node.js 20.9+ and PostgreSQL 15+.

```bash
git clone https://github.com/rohit1914e/skillhub-learning.git
cd skillhub-learning
npm install
cp .env.example .env     # set DATABASE_URL
npm run db:deploy
npm run s3:dev           # terminal 1: local S3-compatible server
npm run db:seed          # demo courses, students and a sample video
npm run dev              # terminal 2: http://localhost:3140
```

Demo accounts (local data only), password `skillhub-demo-2026`: `meera@example.com` (student), `anita@skillhub.dev` (instructor).

For Cloudflare R2 or Supabase Storage, set the `S3_*` variables in `.env` to the provider's endpoint and keys and add a CORS rule allowing `PUT`, `GET` and `HEAD` from your app origin.

## Testing

```bash
npm test             # Vitest against real PostgreSQL and a real S3-compatible server
npm run test:e2e     # Playwright against a production build
npm run typecheck && npm run lint
```

- **Unit and integration (39 tests):** quiz scoring and attempt rules, progress and completion rules, enrolment, catalog, analytics, certificates.
- **End to end (6 tests):** an instructor builds and publishes a course with a real video upload; a student enrols, fails then passes a quiz, watches the video and earns a certificate that an anonymous visitor can verify (with PDF); analytics reflect it; another instructor cannot open the course; security headers; phone layout.

CI runs all of it on every push.

## Known limitations

- Free courses only; there is no payment flow.
- One video per lesson, no captions or adaptive streaming.
- No email sending (no verification or reset emails).
- Local development uses an emulator, not a real cloud bucket.

## License

[MIT](LICENSE) © 2026 Rohit A
