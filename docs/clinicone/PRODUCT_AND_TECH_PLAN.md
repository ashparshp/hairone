# ClinicOne — Product & Technical Plan

**Working name:** ClinicOne  
**Package id:** `com.clinicone.app`  
**Status:** Wave backlog implemented (minus real SMS OTP / Razorpay — still mock); CI + staging compose + launch pack shipped
**Based on:** HairOne (Expo + Express + MongoDB salon marketplace)  
**Goal:** Rebuild the same marketplace concept for medical clinics, ~99% similar product shape, with native mobile + Rust backend + portable PostgreSQL.

### Locked decisions (Phase 0)

| Topic | Decision |
|-------|----------|
| Google login | Skip v1 — phone OTP only |
| Initial fee on reject | Non-refundable (disclosed in UI) |
| Convenience fee bearer | Deducted from clinic net (patient pays listed price) |
| Multi-service appointment | No in v1 |
| “Any doctor” booking | No in v1 |
| Supabase | Optional Postgres host only; auth in Rust |
| Wallet | Skip v1 |
| Specialty taxonomy | Curated list + “Other” |

---

## 1. Vision

ClinicOne is a clinic appointment marketplace for India:

- **Patients** discover clinics, book consultations with specific doctors, pay online or offline.
- **Clinic operators** (doctors / clinic managers) register, pay a platform registration fee, get approved, configure the clinic, and manage day-to-day appointments.
- **Platform admin** (you) controls fees, approvals, payment policy, and sees one-way settlements from online convenience fees.

This is **not** an EMR / hospital HIS. It is a clinic booking + operations + light marketplace platform, modeled closely on HairOne, with clinic-correct domain rules.

### Non-goals (v1)

- Full electronic medical records, prescriptions, lab reports
- Insurance claims / TPA billing
- Multi-hospital enterprise org charts
- iOS app (planned after Android stabilizes)
- Combo / package bookings (clinics do not offer salon-style combos)

---

## 2. What Changes From HairOne

| HairOne | ClinicOne |
|---------|-----------|
| Shop / Salon | **Clinic** |
| Owner | **Clinic Admin** (applicant who registers; may also be a doctor) |
| Barber (no login) | **Doctor** (login-capable staff; owns services) |
| Service (shared by all barbers) | **Consultation / Service** (assigned to one or more doctors) |
| Combo | **Removed** |
| Marketplace commission on every booking | **Registration fee** (initial + final) + optional **3% online convenience fee** |
| Cash → shop owes admin commission | **Offline payments stay with clinic** (no platform cut) |
| Phone OTP only | Phone + OTP (primary); Google OAuth optional later |
| Express + MongoDB | **Rust API + PostgreSQL** |
| Expo React Native | **Native Android (Kotlin)** first, then Swift iOS |
| Partner apply (free) → admin approve | **Paid registration** → initial pay → approve → final pay → unlock ops |

### Patterns to reuse from HairOne

- Payment-order-before-booking (hold intent, verify, then create appointment)
- Atomic slot locking (time buckets + DB constraints / transactions)
- Per-provider calendars (hours, breaks, weekly, special days)
- Appointment status machine + check-in code
- Partner onboarding + admin approval (extended with fees)
- Platform config singleton for business rules
- Background jobs for no-shows, payment expiry, notifications

---

## 3. Product Roles

| Role | Who | Access |
|------|-----|--------|
| **Patient** | End user booking care | Browse clinics, book, pay, cancel, review, support |
| **Clinic Admin** | Person who applied / paid for the clinic | Full clinic config, doctors, managers, schedule, finance view |
| **Manager** | Staff invited by clinic admin | Day ops: schedule, check-in, complete, walk-in, block — limited config |
| **Doctor** | Clinical provider with login | Own calendar, own services, own appointments; optional clinic-wide view if also admin |
| **Platform Admin** | You | Approvals, fee config, payment policy, settlements, support, global stats |

Notes:

- A user can hold multiple roles over time (e.g. patient + clinic admin).
- Doctors are **real user accounts**, unlike HairOne barbers.
- One clinic admin owns one clinic in v1 (same as HairOne 1:1 owner↔shop). Multi-location can wait.

---

## 4. Auth Strategy

### Decision for v1

**Phone number + OTP only** for all roles (patient, clinic staff, platform admin).

Rationale (aligned with your direction):

- India-first, WhatsApp/SMS OTP is familiar
- Same identity for registration fee payer and later clinic login
- Simpler than Google + phone dual identity merge
- Avoids Google Play / OAuth complexity early

Google Sign-In can be added later as an alternate patient login without changing the staff model.

### Auth architecture (portable)

Do **not** couple the app to Supabase Anon Key as the primary security boundary.

Recommended approach:

```
Android App  →  Rust API (JWT / session)  →  PostgreSQL
                      ↓
              OTP provider (MSG91 / Twilio / etc.)
              Email (Resend / SES)
              WhatsApp (optional BSP)
```

Supabase may still be used as a **hosted Postgres** (and optionally Auth), but:

- Mobile app talks **only** to the Rust API.
- No Supabase Anon Key in the Android client for business data.
- RLS is optional defense-in-depth on the DB; the API is the source of truth for authorization.
- Connection string / pooler is an env config — swap to AWS RDS, Neon, AlloyDB, or self-hosted Postgres without rewriting domain logic.

If you want Supabase Auth for OTP later, wrap it behind the Rust API so the client never becomes Supabase-native.

### Auth flows

1. **Patient login:** enter phone → OTP → JWT → home.
2. **Clinic staff login:** same OTP path; role claims loaded from memberships.
3. **Platform admin:** same OTP path; membership in `platform_admins`. **UI lives only in `apps/admin` (Next.js)** — not in mobile apps. Admin APIs are under `/api/v1/admin/*` and require server-side admin checks (JWT + DB membership).
4. **Token model:** short-lived access JWT + refresh token (or rotating refresh); `token_version` invalidate on logout / suspend (HairOne pattern).

---

## 5. Clinic Registration & Fee Model (Core Differentiator)

### CTA on login screen

Bottom of login (secondary, not competing with OTP primary):

> **Manage your clinic**  
> Register as a clinic or doctor partner

Alternate copy options:

- “Become a clinic partner”
- “List your clinic”
- “Doctor / Clinic registration”

Recommended: **Manage your clinic**

### Public application flow (pre-account or soft-account)

Outside the authenticated clinic dashboard:

1. Tap CTA
2. Collect:
   - Phone number (required, becomes login identity)
   - Email (required)
   - Clinic name (required)
   - Clinic photo (required)
   - Applicant full name (required)
   - Optional: supporting document(s) proving clinic exists (registration cert, clinic photo with board, GST, etc.)
   - Location: capture via GPS + editable address fields (required before or during application — prefer during application so admin can review)
3. Show fee breakdown from platform config:
   - **Total registration fee** (e.g. ₹2,000) — set by admin
   - **Initial fee** (e.g. ₹200) — pay now
   - **Final fee** (e.g. ₹1,800) — pay after approval, before ops unlock
4. Pay **initial fee** via Razorpay
5. On successful payment → application status = `pending_review`
6. Notify platform admin (in-app + optional WhatsApp/email)

### Admin review

Admin sees:

- Applicant phone, email, name
- Clinic name, photo, docs, map pin / address
- Payment proof (initial fee paid, amount, Razorpay IDs)
- Approve / Reject (+ reason)

On **approve**:

- Create clinic shell (or mark application approved)
- Create / link Clinic Admin user by phone
- Notify applicant via SMS / WhatsApp / email: “Your clinic is approved. Login with your phone number.”
- Application status → `approved_awaiting_final_payment`

On **reject**:

- Status → `rejected`
- Optional: keep initial fee non-refundable (policy — document clearly in UI); or refund via Razorpay (decide before launch)

### First clinic login after approval

1. Clinic admin logs in with phone + OTP
2. Dashboard gate (full-screen blocking card, not a tiny banner):

   > **Clinic approved**  
   > Pay the remaining registration fee (₹X) to unlock clinic setup.

3. Pay **final fee** via Razorpay
4. On success:
   - Status → `active`
   - Notify platform admin
   - Unlock: clinic profile, doctors, managers, consultations, schedule, online payments toggle

### Fee configuration (admin)

Platform config fields:

| Field | Example | Notes |
|-------|---------|-------|
| `registration_fee_total_paise` | 200000 (₹2,000) | Admin sets total |
| `registration_fee_initial_paise` | 20000 (₹200) | Must be ≤ total |
| `registration_fee_final_paise` | computed or stored | `total - initial` |
| Currency | INR | v1 India only |

Admin UI: set total + initial; final auto-calculated and shown.

### Application state machine

```
draft
  → initial_payment_pending
  → pending_review          (initial paid)
  → rejected
  → approved_awaiting_final_payment
  → active                  (final paid)
  → suspended               (admin action)
```

Ops features (doctors, schedule, accept bookings) require `active`.

---

## 6. Domain Model

### Naming

| Concept | Product name | Notes |
|---------|--------------|-------|
| Tenant | **Clinic** | Physical practice location |
| Bookable offering | **Consultation** (UI) / `Service` (code table) | Duration + price; doctor-linked |
| Appointment | **Appointment** | Replaces Booking |
| Provider | **Doctor** | Can also support “Therapist” later via `provider_type` |
| Staff helper | **Manager** | Ops without being a doctor |
| End user | **Patient** | Same user table, role patient |

Avoid “combo”, “salon”, “barber”, “shop” in UI copy.

### Core relationships

```
User 1──* ClinicMembership (clinic_id, role: clinic_admin | manager | doctor)
Clinic 1──* Service (consultation)
Service *──* Doctor (service_doctor assignment)
Clinic 1──* DoctorProfile (user_id, specialty, bio, photo)
Doctor 1──* ScheduleRules
Patient User 1──* Appointment
Appointment → Clinic, Doctor, Service(s), Payment
```

### Critical rule vs HairOne

**Consultations are doctor-scoped.**

- Clinic creates a consultation (name, duration, price, description).
- Clinic assigns which doctor(s) offer it.
- Patient booking flow: pick clinic → pick doctor (or pick consultation then doctor who offers it).
- Slot generation uses **that doctor’s** calendar only.
- No “any doctor” random assign in v1 unless explicitly enabled later (medical context usually wants a named doctor).

### No combos

Single consultation (or a curated list of selected consultations for one doctor in one slot only if durations sum — **defer multi-service in one slot to v1.1**).  
v1: **one consultation per appointment**.

---

## 7. Appointment & Scheduling

### Clinic-configurable rules (reuse HairOne knobs)

- Buffer time between appointments
- Min booking notice (e.g. 30–60 min)
- Max days in advance (clinic decides — day-by-day horizon)
- Auto-approve vs manual approve
- Slot grid: 15 minutes (same as HairOne) unless clinic needs 10/20 — start with 15

### Doctor schedule

Per doctor:

- Default working hours
- Weekly schedule overrides
- Breaks
- Special hours / leaves / holidays
- Availability toggle

### Appointment statuses

```
pending → upcoming → checked_in → completed
cancelled | no_show | missed | blocked
```

Types: `online` | `walk_in` | `blocked`

### Check-in

Keep a short PIN / code on the appointment ticket (HairOne pattern). Manager/doctor/clinic admin verifies at reception.

### Cancellation / no-show

- Clinic or patient can cancel under rules.
- Auto no-show job for past `upcoming` / `pending`.
- Platform flagging for abusive patients optional (HairOne had this; keep lighter in v1).

---

## 8. Payments & Settlements

### Two payment methods for appointments

| Method | Who collects | Platform take | Settlement |
|--------|--------------|---------------|------------|
| **Offline** (cash / UPI at clinic) | Clinic | **₹0** | None |
| **Online** (Razorpay in app) | Platform (Razorpay) | **3% convenience fee** (configurable) on paid amount | Platform retains fee; **payout net to clinic** |

### Clinic online payments toggle

- Clinic Admin can enable “Accept online payments”.
- When enabled, show patients online option; disclose that convenience fee may apply (or fee is absorbed — **decide UX**: charge patient extra 3% vs deduct from clinic).

**Recommended v1 policy (aligned with your note):**

- Doctor/clinic enables online payments.
- Platform charges **3% convenience fee** on the payment.
- Tell the clinic clearly: “Razorpay / platform convenience fee of 3% applies per online payment.”
- **Default:** deduct 3% from clinic settlement (patient pays listed consultation price). Alternative: patient pays price + 3% — pick one and show it in UI before pay.

### Admin payment policy

Admin can:

- Globally allow/disallow online payments
- Globally allow/disallow offline payments (e.g. force online-only for some periods)
- Set convenience fee percent (default 3%)

If offline is disabled globally, clinics cannot offer cash booking.

### Settlement model (simpler than HairOne)

HairOne: two-way (PAYOUT vs COLLECTION) because cash owed commission.

ClinicOne v1:

- **Offline:** no ledger debt to platform.
- **Online:** platform collects full amount via Razorpay → owes clinic `amount - convenience_fee` → **one-sided PAYOUT**.
- No “clinic owes admin” collection cycle for offline.

Settlement job:

- Periodically (daily/weekly) aggregate completed online appointments per clinic
- Create PAYOUT settlement records
- Admin marks paid / integrates Razorpay Route or X payout later

### Registration fees

- Separate payment type: `registration_initial`, `registration_final`
- 100% platform revenue (not settled to clinic)
- Stored on application / payment ledger for admin reporting

### Wallet

HairOne wallet-for-refunds is optional.  
**v1 recommendation:** Razorpay refunds for failed/cancelled online appointments within policy; skip wallet unless you need it for UX parity.

---

## 9. Feature Spec by Role

### Patient

- Phone OTP login / profile (name, email, gender optional, avatar)
- Browse / search clinics (geo, specialty, name)
- Clinic detail: photos, address, doctors, consultations, ratings
- Book: select consultation → doctor → date → slot → pay method
- View upcoming / past appointments; cancel per policy
- Check-in code on ticket
- Review after completed visit
- Support tickets

### Clinic Admin (after `active`)

- Clinic profile (name, address, GPS, gallery, hours metadata)
- Manage consultations (CRUD)
- Assign consultations to doctors
- Invite / manage doctors and managers (phone-based invites)
- Doctor schedules
- Day schedule board (approve, check-in, complete, no-show, walk-in, block)
- Toggle accept online payments
- View payout settlements (read-only)
- Stats: today’s appointments, revenue (online vs offline)

### Manager

- Day schedule board for the clinic
- Walk-in / block
- No fee / registration access
- No global finance config

### Doctor

- Own schedule editing (or clinic admin edits — configurable; start with clinic admin + doctor both)
- Own consultations visibility
- Own appointment list / day view
- Check-in / complete for own patients

### Platform Admin

- Dashboard metrics (users, clinics, appointments, registration revenue, convenience fee revenue)
- Application queue (approve / reject)
- Fee config (total / initial registration; convenience %)
- Payment method policy (online/offline enable)
- Clinic suspend / reactivate
- Settlement payout queue
- Support inbox
- System health (Razorpay connectivity)

---

## 10. UI / UX Principles

Goals: **consistent**, calm medical product — not a noisy marketplace dashboard.

### Global design system (Android first)

Define tokens early and reuse everywhere:

- Color: primary, secondary, surface, success, warning, danger, text levels
- Typography: display / title / body / caption (expressive but professional; avoid Inter-default look)
- Spacing scale: 4 / 8 / 12 / 16 / 24 / 32
- Radius, elevation, icon sizes
- Motion: 2–3 purposeful transitions (screen enter, success confirmation, gate unlock after final payment)

### Composition rules

- One job per screen
- Login: brand + phone OTP + secondary CTA “Manage your clinic”
- Registration fee screens: clear fee math (total / paid / remaining)
- Clinic dashboard gate for final payment: blocking, celebratory-but-clear
- Patient home: discovery first; avoid admin-style stats
- Staff schedule: dense but scannable day timeline (HairOne schedule is the reference UX)

### Consistency across roles

Shared components:

- `AppButton`, `TextField`, `OtpInput`, `FeeBreakdown`, `StatusChip`, `EmptyState`, `DoctorAvatar`, `SlotPicker`, `AppointmentCard`, `MoneyText`

Same status colors for appointment states across patient and staff.

### Accessibility & mobile

- Large tap targets for OTP and schedule actions
- Offline-friendly error states
- Loading skeletons for lists
- Hindi-ready copy keys later (v1 English + simple Indian English)

---

## 11. Technical Architecture

### Stack

| Layer | Choice | Why |
|-------|--------|-----|
| Android | Kotlin, Jetpack Compose, Material 3 (customized tokens) | Native UX |
| Networking | Ktor client or Retrofit + OkHttp | Typed API |
| Local | DataStore + Room (cache) | Session, offline read cache |
| Backend | Rust (Axum or Actix-Web) | Performance, safety, “native” server |
| DB | PostgreSQL | Portable; swap hosts freely |
| Migrations | SQLx migrate or Refinery / SeaORM migrations | Versioned schema |
| Auth | Custom OTP + JWT in Rust | No Anon Key in client |
| Payments | Razorpay Orders + Webhooks | Same as HairOne |
| Files | S3-compatible (DO Spaces / Cloudflare R2 / S3) | Clinic photos, docs |
| Jobs | Tokio cron / separate worker binary | Settlements, no-show, OTP cleanup |
| iOS (later) | Swift / SwiftUI | Same API |

### Suggested repo layout (new project)

```
clinicone/
├── apps/
│   ├── android/          # Kotlin
│   └── ios/              # later
├── backend/
│   ├── api/              # Axum HTTP
│   ├── domain/           # pure business logic
│   ├── infra/            # postgres, razorpay, s3, sms
│   └── worker/           # background jobs
├── docs/
└── packages/             # optional OpenAPI / shared types
```

HairOne stays as reference; ClinicOne is a **new codebase**, not a rename of HairOne.

### Backend module map

```
auth          OTP, JWT, sessions
users         profiles
applications  clinic registration + fee payments
clinics       tenant CRUD, memberships
doctors       profiles, schedules
services      consultations + doctor assignment
appointments  booking, slots, status machine
payments      Razorpay orders, webhooks, registration fees
settlements   online payout aggregation
admin         config, approvals, finance (`/api/v1/admin/*` only)
support       tickets (patient/clinic on `/api/v1/support/*`; staff on `/api/v1/admin/support/*`)
notifications SMS / WhatsApp / email adapters
```

Clients:

| Surface | Scope |
|---------|--------|
| Android / iOS | Patients + clinic staff (clinic_admin / manager / doctor) |
| `apps/admin` Next.js | Platform admin only |

### API style

REST + JSON under `/api/v1/...`  
Admin mutations must use `/api/v1/admin/...` suffixes; never reuse patient/clinic routes for privileged actions.  
OpenAPI generated from Rust (utoipa or similar) → Android client generation optional.

Idempotency keys on payment and booking create endpoints.

### Database portability rules

1. Standard PostgreSQL only (no Supabase-only extensions required for core).
2. All secrets server-side.
3. File URLs stored as keys; CDN/base URL in config.
4. Time stored as `timestamptz`; display in IST for India v1.
5. Money as `bigint` paise (never float).

---

## 12. Suggested PostgreSQL Schema (v1 sketch)

```sql
-- users & auth
users (id, phone unique, email, name, avatar_url, token_version, created_at, ...)
otp_challenges (id, phone, code_hash, expires_at, attempts, ...)
refresh_tokens (id, user_id, token_hash, expires_at, revoked_at)

-- platform
platform_admins (user_id)
platform_config (
  id, -- singleton
  registration_fee_total_paise,
  registration_fee_initial_paise,
  convenience_fee_bps,          -- 300 = 3%
  online_payments_enabled,
  offline_payments_enabled,
  ...
)

-- registration
clinic_applications (
  id, applicant_user_id nullable,
  phone, email, applicant_name,
  clinic_name, clinic_photo_key,
  address_line, city, state, pincode,
  lat, lng,
  status,
  initial_payment_id, final_payment_id,
  reviewed_by, reviewed_at, reject_reason,
  created_at, ...
)
application_documents (id, application_id, file_key, kind)

-- tenant
clinics (
  id, application_id, name, slug,
  owner_user_id,
  status, -- active | suspended
  address..., lat, lng,
  accept_online_payments,
  buffer_minutes, min_notice_minutes, max_advance_days,
  auto_approve_appointments,
  ...
)
clinic_memberships (
  id, clinic_id, user_id,
  role, -- clinic_admin | manager | doctor
  is_active, invited_at, accepted_at
)
doctor_profiles (
  user_id, clinic_id,
  specialty, bio, photo_key, display_name,
  is_available
)

-- catalog
services (
  id, clinic_id, name, description,
  duration_minutes, price_paise,
  is_active
)
service_doctors (
  service_id, doctor_user_id,
  primary key (service_id, doctor_user_id)
)

-- scheduling
doctor_schedules (... default hours, timezone)
doctor_weekly_hours (...)
doctor_breaks (...)
doctor_special_hours (...)

-- appointments
appointments (
  id, clinic_id, doctor_user_id, patient_user_id, service_id,
  date, start_at, end_at,
  status, type,
  payment_method, -- offline | online
  price_paise, convenience_fee_paise, clinic_net_paise,
  check_in_code,
  settlement_id nullable,
  ...
)
appointment_slot_locks (
  doctor_user_id, slot_key, appointment_id
  unique (doctor_user_id, slot_key)
)

-- payments
payments (
  id, kind, -- registration_initial | registration_final | appointment
  status, amount_paise, fee_paise,
  razorpay_order_id, razorpay_payment_id,
  user_id, clinic_id nullable, application_id nullable, appointment_id nullable,
  ...
)

settlements (
  id, clinic_id, period_start, period_end,
  gross_paise, fee_paise, net_paise,
  status, -- pending | paid
  paid_at, reference
)

reviews (...), support_tickets (...), notifications_outbox (...)
```

Indexes: geo (optional PostGIS later; v1 lat/lng + app-side distance), appointment doctor+time, payments razorpay ids unique.

---

## 13. Key User Journeys (End-to-End)

### A. Clinic joins platform

```
Login CTA → Application form → Pay initial fee
→ Admin review → Approve → Notify (SMS/WA/Email)
→ Clinic admin OTP login → Pay final fee gate
→ Configure clinic → Add doctors & consultations
→ Assign services to doctors → Set schedules
→ (Optional) Enable online payments → Go live
```

### B. Patient books online

```
OTP login → Discover clinic → Open clinic
→ Choose consultation → Choose doctor
→ Pick slot → Pay online (Razorpay)
→ Appointment confirmed → Show ticket + check-in code
```

### C. Patient books offline

```
Same until pay → Choose Pay at clinic
→ Appointment created (if offline allowed)
→ Pay at reception → Staff marks completed
→ No platform settlement line
```

### D. Reception day ops

```
Manager/Doctor opens Day Schedule
→ See timeline → Check-in with code
→ Complete / No-show / Walk-in / Block
```

### E. Admin settlement

```
Worker aggregates completed online appointments
→ Settlement pending for clinic
→ Admin pays out net → Mark paid
```

---

## 14. Notifications

| Event | Channel |
|-------|---------|
| OTP | SMS (WhatsApp optional later) |
| Application received (admin) | In-app + email |
| Initial payment success | SMS/email to applicant |
| Application approved / rejected | SMS + WhatsApp (if available) + email |
| Final payment due / success | In-app + SMS/email; notify admin on success |
| Appointment booked / cancelled | SMS to patient + clinic push/SMS |
| Settlement paid | Email/SMS to clinic admin |

Use an **outbox table** in Postgres; worker sends — keeps Rust API request path fast and portable.

---

## 15. Security & Compliance (pragmatic v1)

- TLS everywhere; secrets in env / secret manager
- Rate-limit OTP and auth endpoints
- Hash OTPs; short TTL; attempt limits
- JWT + token versioning; suspend kills sessions
- Server-side price computation (never trust client amounts)
- Webhook signature verification (Razorpay)
- Private document storage (signed URLs)
- Audit log for admin approve/reject, fee changes, suspensions
- Soft delete where needed; retain payment records
- Privacy policy + terms covering registration fee non-refundable policy
- Not claiming HIPAA/ABDM compliance in v1; avoid storing clinical notes beyond appointment metadata

---

## 16. Build Phases

### Phase 0 — Foundations (1–2 weeks)

- Repo scaffold: Rust API + Postgres migrations + Android empty app
- Design tokens + auth screens shell
- Health check, config, CI
- Decision lock: fee refund policy, convenience fee bearer (clinic vs patient)

### Phase 1 — Auth + Admin config + Applications (2–3 weeks)

- Phone OTP auth
- Platform admin bootstrap
- Registration fee config
- Application form + file upload
- Razorpay initial fee
- Admin approve/reject + notifications
- Final fee gate on clinic dashboard

### Phase 2 — Clinic setup (2 weeks)

- Clinic profile + location
- Doctors & managers memberships
- Consultations + doctor assignment
- Doctor schedules
- Online payment toggle

### Phase 3 — Patient booking (2–3 weeks)

- Discovery / search
- Slot engine
- Offline booking
- Online booking + Razorpay
- Appointment ticket + cancel
- Check-in code

### Phase 4 — Day ops + settlements (2 weeks)

- Staff day schedule board
- Walk-in / block / status transitions
- No-show job
- Online settlement aggregation + admin payout UI

### Phase 5 — Polish (1–2 weeks)

- Reviews, support tickets
- Push notifications
- Analytics for admin
- Hardening, Play Store prep

### Phase 6 — iOS (after Android soft launch)

- SwiftUI client against same API
- Feature parity

### Wave backlog (post–Phase 6 hardening)

Implemented except real OTP provider and Razorpay (mocks remain): refresh-token rotation, rate limits, CORS allowlist, admin BFF + ops console, discovery polish, force-update floors, analytics/push scaffolds, CI (`cargo test` + admin `pnpm build` + Android assemble), staging Postgres compose, and `docs/launch/` store pack.

---

## 17. Open Decisions (resolve before / during Phase 0)

| # | Topic | Options | Recommendation |
|---|-------|---------|----------------|
| 1 | Product name | ClinicOne / other | Decide before Play listing |
| 2 | Google login | Skip / patients only | **Skip v1** — phone OTP |
| 3 | Initial fee refund on reject | Non-refundable / refund | **Non-refundable** (disclose in UI) |
| 4 | Convenience fee bearer | Clinic net vs patient surcharge | **Deduct from clinic** (patient sees listed price) |
| 5 | Multi-service appointment | No / yes | **No** in v1 |
| 6 | “Any doctor” booking | No / yes | **No** in v1 |
| 7 | Supabase usage | Hosted Postgres only vs Auth too | **Postgres host only**; auth in Rust |
| 8 | Wallet | Port / skip | **Skip** v1 |
| 9 | Manager invites | SMS deep link / in-app phone add | Phone add + OTP on first login |
| 10 | Specialty taxonomy | Free text / curated list | Curated list + “Other” |

---

## 18. Success Metrics

- Clinic applications started / initial paid / approved / final paid / active
- Time-to-first-appointment after activation
- % online vs offline appointments
- Convenience fee revenue vs registration fee revenue
- No-show rate
- Admin approval SLA (hours)

---

## 19. Reference Map: HairOne → ClinicOne Implementation

| HairOne area | Path (reference) | ClinicOne target |
|--------------|------------------|------------------|
| Auth OTP | `backend/src/controllers/authController.js` | `backend/auth` |
| Booking core | `backend/src/services/bookingService.js` | `appointments` domain |
| Slots | `shopController.getShopSlots` + `scheduleUtils` | `slots` module |
| Payments | `paymentService` + `razorpayService` | `payments` + webhook |
| Settlements | `settlementService` (simplify to PAYOUT-only) | `settlements` |
| Partner apply | `admin` apply/process | `applications` + fee states |
| Owner schedule UI | `frontend/app/salon/shop-schedule.tsx` | Android staff DaySchedule |
| Admin finance | `frontend/app/admin/finance.tsx` | Admin settlements (one-way) |
| System config | `SystemConfig` model | `platform_config` |

---

## 20. Immediate Next Steps

1. Confirm open decisions in §17 (especially fee refund + convenience fee bearer).
2. Freeze product name and package id (`com....clinicone`).
3. Scaffold new `clinicone` repo (or sibling folder) with Rust + Postgres + Android.
4. Implement Phase 0–1: auth, fee config, paid application pipeline.
5. Keep HairOne running as behavioral reference; do not migrate Mongo data unless you explicitly want a salon→clinic data port (not recommended).

---

## Appendix A — Login screen information architecture

```
┌─────────────────────────────┐
│         Brand mark          │
│     ClinicOne / wordmark    │
│                             │
│   Phone number              │
│   [ Send OTP ]              │
│   OTP fields                │
│   [ Continue ]              │
│                             │
│  ─────────────────────────  │
│  Manage your clinic         │
│  Register as a partner →    │
└─────────────────────────────┘
```

## Appendix B — Fee math example

Admin sets total = ₹2,000, initial = ₹200 → final = ₹1,800.

| Step | Amount | Status after |
|------|--------|--------------|
| Apply + pay initial | ₹200 | `pending_review` |
| Admin approves | ₹0 | `approved_awaiting_final_payment` |
| Clinic pays final | ₹1,800 | `active` |
| Platform registration revenue | ₹2,000 | — |

Online appointment example: consultation ₹1,000, convenience 3%:

- Patient pays ₹1,000
- Platform fee ₹30
- Clinic net ₹970 (settled in PAYOUT)
- Offline appointment ₹1,000: clinic keeps ₹1,000; platform ₹0

## Appendix C — Glossary

- **Consultation:** bookable service offered by assigned doctor(s)
- **Clinic Admin:** fee-paying registrant who owns clinic config
- **Final payment gate:** blocking UI until registration final fee is paid
- **Convenience fee:** platform % on online appointment payments only
- **One-sided settlement:** platform → clinic payouts only; no offline collections
