# <img src="assets/hero.png" alt="Habit & Goal Tracking API: daily check-ins and streaks that follow your timezone" width="100%">

[![CI](https://github.com/brunovhk/habit-tracker-api/actions/workflows/ci.yml/badge.svg)](https://github.com/brunovhk/habit-tracker-api/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/brunovhk/habit-tracker-api/graph/badge.svg)](https://codecov.io/gh/brunovhk/habit-tracker-api)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

REST API for tracking personal habits and goals with daily check-ins and timezone-aware streaks (`User -> Goal -> Daily Check-in -> Stats`).

**TypeScript strict mode, zero `any`.**

Built with NestJS, TypeScript, Prisma (PostgreSQL), JWT, class-validator, Jest, Docker Compose and Swagger.

## Features

- Registration and login with argon2id password hashing.
- Short-lived access tokens and single-use refresh tokens with reuse detection.
- Hand-written global JWT guard.
- Goals and daily check-ins, strictly scoped to their owner.
- Current streak, longest streak and completion rate in the goal's timezone.
- Rate limiting on the public authentication endpoints.

## Quickstart with Docker

Requirements: Docker with Compose. The demo data also needs Node.js 24+.

```bash
cp .env.example .env
```

Edit `.env`:

| Variable | What to set |
| --- | --- |
| `POSTGRES_PASSWORD` | A password of your choice (letters and digits) |
| `DATABASE_URL`, `TEST_DATABASE_URL` | Replace `change_me` with the same password |
| `JWT_SECRET` | At least 32 random characters |
| `SEED_USER_PASSWORD` | Password of the demo account |

A secret can be generated with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Start the API and PostgreSQL. Pending migrations are applied on startup.

```bash
docker compose up --build -d
```

- API: http://localhost:3000
- Swagger UI: http://localhost:3000/docs (the root, http://localhost:3000/, redirects here)
- OpenAPI document: http://localhost:3000/docs-json

## Database migrations and seed

```bash
npm ci                  # also generates the Prisma client
npm run prisma:deploy   # apply migrations (the container already does this)
npm run db:seed         # create the demo account and its history
```

The seed creates `demo@example.com` (password: your `SEED_USER_PASSWORD`) with eleven goals (two archived) and five months of check-ins. The goals cover a long live streak, a recent break, a weekday-only habit, a brand-new goal, an untouched one and a few notes, so every screen has data to show. It recreates only that account, so it is safe to run again. In the Docker image, which has no TypeScript tooling, run the compiled seed instead: `docker compose exec api npm run db:seed:prod` (it reads `SEED_USER_PASSWORD` from the container). The history ends today, or on `SEED_ANCHOR_DATE` if set, and the same date always gives the same rows.

During development, `npm run prisma:migrate` creates new migrations.

## 5-minute demo with Swagger UI

Open http://localhost:3000/docs and use **Try it out** on each step.

1. **Register** with `POST /auth/register`:
   ```json
   {
     "email": "jane.doe@example.com",
     "password": "<choose-a-password>",
     "timezone": "America/Sao_Paulo"
   }
   ```
2. **Log in** with `POST /auth/login` using the same email and password. Copy the `accessToken`.
3. Click **Authorize**, paste the token and confirm.
4. **Create a goal** with `POST /goals` and copy its `id`:
   ```json
   { "title": "Read for 20 minutes" }
   ```
5. **Add check-ins** with `POST /goals/{id}/check-ins`. Send `{}` for today, then a past day such as `{ "date": "2026-12-01" }`.
6. **See the statistics** with `GET /goals/{id}/stats`:
   ```json
   {
     "currentStreak": 2,
     "longestStreak": 2,
     "completionRate": 100,
     "totalCheckIns": 2
   }
   ```
   The values above assume the past day was yesterday.

To explore ready-made history instead, run the seed and log in as `demo@example.com`.

Access tokens last 15 minutes and are returned in the response body. The refresh token is never in a response body: login and refresh set it as an `HttpOnly`, `SameSite=Strict` cookie named `refresh_token`, scoped to `/auth` (and `Secure` when `NODE_ENV=production`). Call `POST /auth/refresh` with that cookie to get a new access token and a rotated cookie. Browser clients must send requests with credentials.

## Endpoints

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Liveness check |
| `POST` | `/auth/register` | Public | Create an account |
| `POST` | `/auth/login` | Public | Get an access token and set the refresh cookie |
| `POST` | `/auth/refresh` | Cookie | Rotate the refresh cookie into a new access token |
| `GET` | `/auth/me` | Bearer | Get the signed-in user |
| `POST` | `/auth/logout` | Cookie | Revoke the refresh token and clear the cookie |
| `POST` | `/goals` | Bearer | Create a goal |
| `GET` | `/goals?archived=` | Bearer | List goals, newest first |
| `GET` | `/goals/:id` | Bearer | Get a goal |
| `PATCH` | `/goals/:id` | Bearer | Update or archive a goal |
| `DELETE` | `/goals/:id` | Bearer | Delete a goal and its check-ins |
| `POST` | `/goals/:id/check-ins` | Bearer | Check in for a day |
| `GET` | `/goals/:id/check-ins?month=YYYY-MM` | Bearer | List a month of check-ins |
| `DELETE` | `/goals/:id/check-ins/:date` | Bearer | Delete the check-in of a day |
| `GET` | `/goals/:id/stats` | Bearer | Streaks and completion rate |

## How streaks work

- "Today" is resolved in the goal's timezone, falling back to the owner's.
- A check-in `date` defaults to today. Past dates are accepted; future dates are not.
- `currentStreak` counts consecutive days ending today or yesterday.
- `completionRate` is the percentage of tracked days with a check-in. Tracking starts at goal creation or the first check-in, whichever is earlier, and today counts only once checked in.
- Archived goals accept no new check-ins, but their history can still be corrected.

The calculation is a pure function in [`src/stats/streak-calculator.ts`](src/stats/streak-calculator.ts).

## Data model

Generated from the Prisma schema by `prisma-erd-generator`. Run `npm run erd:sync` after changing the schema; CI fails if the diagram is stale.

<!-- erd:start -->

```mermaid
erDiagram

  "users" {
    String id "PK"
    String email 
    String password_hash 
    String name "nullable"
    String timezone 
    DateTime created_at 
    DateTime updated_at 
    }
  

  "goals" {
    String id "PK"
    String user_id 
    String title 
    String description "nullable"
    String timezone "nullable"
    Boolean is_archived 
    DateTime created_at 
    DateTime updated_at 
    }
  

  "check_ins" {
    String id "PK"
    String goal_id 
    DateTime date 
    String note "nullable"
    DateTime created_at 
    }
  

  "refresh_tokens" {
    String id "PK"
    String user_id 
    String token_hash 
    DateTime expires_at 
    DateTime revoked_at "nullable"
    DateTime created_at 
    }
  
    "goals" }o--|| "users" : "user"
    "check_ins" }o--|| "goals" : "goal"
    "refresh_tokens" }o--|| "users" : "user"
```

<!-- erd:end -->

## Local development

With Node.js 24+ and the database from Compose:

```bash
npm ci
docker compose up -d db
npm run prisma:deploy
npm run start:dev
```

## Configuration

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | none | PostgreSQL connection string |
| `JWT_SECRET` | Yes | none | Signing secret, 32+ characters |
| `NODE_ENV` | No | `development` | `development`, `production` or `test` |
| `PORT` | No | `3000` | HTTP port |
| `JWT_ACCESS_TTL_SECONDS` | No | `900` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | No | `7` | Refresh token lifetime |
| `AUTH_RATE_LIMIT` | No | `10` | Requests per window on register, login and refresh |
| `AUTH_RATE_LIMIT_TTL_SECONDS` | No | `60` | Rate limit window |
| `CORS_ORIGIN` | No | none | Comma-separated browser origins allowed to call the API with credentials. CORS is off when unset. Use the SPA's exact origin, on the same root domain as the API, so the `SameSite=Strict` cookie is sent |
| `TRUST_PROXY` | No | none | Set it behind a reverse proxy so the rate limit counts each client instead of the proxy: the number of proxies in front of the API (usually `1`), `true`, or trusted addresses such as `loopback, 172.16.0.0/12`. Leave it unset when clients connect directly, because a client could then spoof `X-Forwarded-For` |

Docker Compose also requires `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`. See [`.env.example`](.env.example).

## Testing

```bash
npm test            # unit tests, no database needed
npm run test:e2e    # E2E tests
npm run test:cov    # both, with coverage thresholds
npm run lint
npm run typecheck
```

E2E and coverage runs write to a separate database, set in `TEST_DATABASE_URL`. Create it once with the Compose database running:

```bash
docker compose exec db sh -c 'createdb -U "$POSTGRES_USER" "${POSTGRES_DB}_test"'
```

Then apply the migrations to it by running `npm run prisma:deploy` with `DATABASE_URL` set to the value of `TEST_DATABASE_URL`.

## Project structure

```text
src/
  auth/        registration, tokens, JWT guard
  goals/       goals CRUD and ownership
  check-ins/   daily check-ins
  stats/       streak engine and statistics
  common/      calendar dates, shared DTOs, Prisma errors
  config/      environment, validation, Swagger
prisma/        schema, migrations, seed
test/          E2E tests
```

## Known limitations

- Every day is expected; goals have no weekly frequency.
- Rate limit counters are in memory and per instance. Behind a reverse proxy, all clients share the proxy's address unless `TRUST_PROXY` is set.
- Access tokens remain valid until they expire, even after logout.
- The goal list is not paginated.
- A user's timezone cannot be changed after registration.
- Swagger UI is served in every environment.

## License

[MIT](LICENSE)
