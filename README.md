<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## MySQL database

The application uses TypeORM with MySQL. Copy `.env.example` to `.env` and set
`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` and `DB_NAME` for your MySQL
server before starting the application. The database must already exist.

Schema synchronization is disabled to avoid changing production databases
implicitly. Entities and migrations must be added as the domain schema is defined.
Automated tests do not connect to MySQL.

## Admin dashboard

- `GET /api/dashboard` returns live establishment and user totals, account statuses,
  monthly registrations for the last six months, and the five most recently created
  establishments with their user counts. It requires the `dashboard.read` permission.
- `GET /api/dashboard/export` downloads the same scoped data as an Excel workbook
  (`.xlsx`) with summary, registration, and establishment worksheets.
- Platform administrators see platform-wide data. Other dashboard users are restricted
  to their associated establishment; users without an establishment scope are denied.

The dashboard reports only user and establishment data currently persisted by the API;
it does not display placeholder document, conversation, or activity metrics.

## Chat reports

- `GET /api/admin/conversations/reports` lists reported assistant messages for administrators
  with the `conversations.read` permission. School administrators are restricted to their
  establishment; platform administrators can optionally filter by `schoolId`.
- `DELETE /api/admin/conversations/reports/:id` requires `conversations.write` and removes
  only the report marker; the conversation and its messages are retained.
- Supports `page`, `limit` (maximum 100), `search`, and ISO-8601 `from`/`to` date filters.
- The endpoint returns the reported answer, its preceding user question, user identity,
  conversation, report timestamps, and the provider/model recorded when the answer was generated.
- Apply pending database changes with `npm run migration:run` after checking `DATABASE_URL`.

## Audit log

- `GET /api/audit` lists audited actions, newest first, and requires `audit.read`. School
  administrators only see their establishment; platform administrators see everything and can
  filter by `schoolId`. No route can create, edit, or delete an entry.
- Supports `page`, `limit` (maximum 100), `search`, `action`, `outcome` (`SUCCESS` or
  `FAILURE`), and ISO-8601 `from`/`to` date filters.
- Audited routes are listed in `src/modules/audit/audit.catalog.ts`; add new sensitive routes
  there. Only the names of submitted fields are stored, never their values.
- Requests rejected before reaching a controller (missing permission, rate limit) are not logged.
- Run `npm run migration:run` before deploying: it creates the `audit_logs` table and its
  signature columns. Without them, entries cannot be written.
- Non-repudiation: PostgreSQL refuses to update, delete, or truncate `audit_logs`. When
  `AUDIT_SECRET` (at least 32 characters) is set, each entry also carries an HMAC-SHA256
  signature that includes the previous entry's. Without it, entries are stored unsigned.
- Keep `AUDIT_SECRET` out of the database and never change it: existing entries would be
  reported as altered. Generate it once with `openssl rand -hex 32`.
- `GET /api/audit/integrity` (platform administrators) checks the whole chain and returns the
  first suspicious entry. It cannot detect the removal of the most recent entries.

## AR assistance

- An equipment is a real object (machine, panel…) attached to a document space, with linked
  documents and ordered steps (`title`, `instruction`, optional `warning` and proof page).
- `GET|POST /api/spaces/:spaceId/equipments`, `GET|PATCH|DELETE /api/equipments/:id`. Writing
  requires `spaces.write`. Users only see the documents and proofs they are allowed to read.
- `GET /api/equipments/:id/qr` returns the SVG QR code to print. It contains
  `closeia:equipment:<id>`; access is still checked when the mobile app opens it.
- `POST /api/equipments/:id/assist` (`chat.use`) takes a `stepId`, a `question`, or both, and
  returns `{ status, answer, references }`. The RAG only searches the linked documents the user
  can read; references have the same shape as in the chat.
- Interventions record a user's visit: `POST /api/equipments/:id/interventions` starts one or
  resumes the open one, then `POST /api/interventions/:id/steps/:stepId/confirm`, `/photos`
  (JPEG or PNG, 10 MB, 10 photos) and `/complete` (optional `note`). A completed one is final.
- `GET /api/interventions` lists the user's own history. With `equipmentId`, users who have
  `spaces.write` see everyone's interventions on that equipment.
- Run `npm run migration:run` before deploying (`equipments`, `equipment_interventions`).

## Account settings

- `GET /api/auth/me` returns the authenticated user's profile, assigned roles,
  establishment, account status, sign-in dates, Google connection status, and a
  boolean indicating whether a CloseIA password is configured. It never returns a
  password or password hash.
- `PATCH /api/auth/profile` updates only the authenticated user's first and last name.
- `PATCH /api/auth/password` verifies the current password, updates its Argon2id hash,
  revokes existing sessions, and returns a replacement web session. Google-managed
  accounts change their password through Google Workspace instead.
- Theme preference (`auto`, `light`, or `dark`) is stored locally by the frontend and
  does not require an API endpoint or database migration.

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project:

```bash
$ npm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/overview) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
