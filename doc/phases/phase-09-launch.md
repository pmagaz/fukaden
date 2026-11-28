# Phase 9 — Launch (Release 2)

**Status:** Not started · **Estimate:** 2 weeks · **Depends on:** Phase 8 gate · **Decisions needed:** hosting provider for the server (owner, guided by D2); target load numbers (owner)

## Goal

Online player-vs-player in production: reliable hosting, monitoring, backups, a passed load test, and the legal/privacy basics in place.

## Prerequisites

- [ ] Phase 8 gate passed.
- [ ] Owner sets target load (e.g. concurrent matches to support) and picks hosting. If not set, **stop and ask**.

## Read first

`07-backend-decision.md`, `10-risks.md`, `03-architecture.md` §7.

## Steps

### 9.1 Production infrastructure
- [ ] Server hosting per D2 (e.g. the framework's managed cloud, a container platform, or a VPS); domain and TLS; separate staging and production environments; secrets in environment configuration.
- [ ] Client production build points to the production server.

### 9.2 Observability
- [ ] Structured server logs; client and server error tracking; metrics: concurrent players, active matches, match duration, errors, message latency.
- [ ] Alerts for server down, error spikes, database issues.

### 9.3 Load test
- [ ] Bot clients play many concurrent matches against staging until the owner's target is reached; record CPU, memory, latency.
- [ ] Fix bottlenecks; repeat until targets are met.

### 9.4 Data safety
- [ ] Automatic database backups; one tested restore.

### 9.5 Privacy and legal
- [ ] Privacy policy and terms (the owner provides final text); only essential cookies by default; account deletion removes personal data (EU users: GDPR).
- [ ] Final IP review: no Hearthstone/Blizzard names, texts, art, sounds or look anywhere. Owner seeks legal advice before public launch.

### 9.6 Launch checklist
- [ ] Rollback plan (previous client and server versions deployable in minutes).
- [ ] Engine version compatibility check between client and server in production.
- [ ] Version tag `v2.0.0`; changelog; update `README.md` and `08-roadmap.md`.

## Gate

- [ ] Production live; monitoring and alerts active.
- [ ] Load test meets the owner's targets.
- [ ] Backup restore tested.
- [ ] Privacy/legal items done.
- [ ] Phase summary written below.

## Out of scope

Ranked seasons, monetisation, mobile app store builds.

## Pitfalls

- Launching without a tested restore.
- Client and server deployed with different engine versions.

## Phase summary

_(Fill in at the end.)_
