# SafaSocial

SafaSocial is a proprietary short-video social platform project, designed mobile-first for web and Android (initially as a Progressive Web App).

## Project status

**Stage 1 — foundation prototype.** The current frontend is a visual prototype. Login, persistent uploads, comments, creator profiles, ads, and live streaming are not yet connected to production services.

## Structure

- `frontend/` — responsive mobile-first web interface
- `backend/` — Cloudflare Worker API starter
- `database/` — initial Cloudflare D1 schema

## Local preview

Open `frontend/index.html` in a browser, or serve the `frontend` directory with a static development server.

## Deployment notes

Create dedicated SafaSocial Cloudflare resources before configuring bindings. Do not reuse or modify resources, environment variables, or secrets from SafaChat or Zyroxzyra. Never commit credentials, API tokens, private user data, or production secrets.

The D1 schema in `database/schema.sql` is a starting point; apply it only to a newly created SafaSocial database after reviewing it.

## Rights

Copyright (c) 2026 SafaSocial. All rights reserved. No license is granted to copy, modify, redistribute, or commercially use this project. The repository is public for visibility; GitHub's Terms of Service still permit viewing and forking within GitHub. Consider making the repository private if source-code confidentiality is essential.
