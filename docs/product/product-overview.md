# Product Overview

DentMitra is a multi-tenant dental clinic management system. This repository delivers the clinic-facing SaaS and the trusted backend/control-plane API. A separate Super Admin application manages tenants through the platform API.

## Clinic-facing responsibilities

The clinic application supports:

- Firebase-authenticated clinic access;
- role-aware workspaces for administrators, doctors, and reception;
- patient registration, records, notes, prescriptions, media, billing, and corrections;
- appointments, follow-ups, calendar tasks, Work Entry, case/treatment progress, and doctor recall;
- doctor-to-reception laboratory requests and lab tracking;
- patient payment collection and clinic finance operations;
- staff, treatment protocol, clinic profile, and clinic-user administration.

## Platform responsibilities

The platform API supports tenant creation, secure first-admin credential bootstrap, logo handling, controlled provisioning, commercial/trial state, schema upgrades, backups, and platform operator access. Platform operations must not expose patient-level clinic data as a normal management feature.

## Product principles

- Tenant isolation is more important than convenience.
- Clinical and financial facts must remain traceable.
- The backend enforces authorization; the UI presents it.
- A clinic should be able to grow its own operational data without sharing a database with another clinic.
- Operational automation must preserve explicit gates for high-impact actions.

Growth plans are maintained under `docs/business/`; earlier rollout planning is
retained as historical evidence under `docs/history/rollout/`.
