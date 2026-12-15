# Architecture and implementation plan

1. Set up versioned SQLite migrations, relational constraints, and transactional demo fixtures.
2. Add same-origin session authentication, role gates, and resource checks for clinical access.
3. Connect the patient, oncologist, and administrator portals to the workflow API.
4. Exercise permissions and persistence with isolated HTTP integration tests and verify the built application in a browser.

One Node process serves Express and the compiled React frontend on the same origin. In development, Vite runs as Express middleware. SQLite stores structured data, session token hashes, and small document blobs so an upload and its audit event can commit together. `server/database.ts` provides typed parameter binding, migrations, and transaction boundaries without a native add-on. `server/routes` implements domains, `shared` defines common validation data and responses, and `src` provides the three portals.

The frontend bundles only the icons it uses and compiles JSX through Vite’s built-in transform. The demonstration includes its artwork and uses the system font, so the browser can load it offline after setup.

## Authorization and transactions

- Patients own their record. A verified, active oncologist needs a current primary assignment or a patient-accepted referral, plus an explicit grant to read patient history, documents, and the clinical timeline. Grant withdrawal takes effect on the next request. Administrators can oversee appointment and account status and read operational audit events. Clinical endpoints enforce a separate permission boundary.
- An accepted primary request closes the previous primary assignment and withdraws that clinician's existing grant. A partial unique index enforces one active primary and another limits patients to one pending primary request. A patient can cancel a pending request. Referrals grant a separate care relationship when accepted, and patients can end a referral.
- Availability holds concrete, non-overlapping intervals. Booking and rescheduling check doctor and patient conflicts; a SQLite uniqueness constraint protects active bookings of the same slot. The other party decides on a proposed slot. SQLite `BEGIN IMMEDIATE` groups decisions, matching notifications, and their audit events.
- Session tokens are random, delivered via HttpOnly, SameSite=Strict cookies, and hashed before storage. Passwords use salted scrypt. Sensitive responses use `Cache-Control: no-store`. Mutations require a matching origin when supplied, reject cross-site browser requests, and restrict body formats. Audit events contain action and record identifiers, without clinical note content.
