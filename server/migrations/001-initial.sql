CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('patient','doctor','admin')),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  demo INTEGER NOT NULL DEFAULT 0 CHECK(demo IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE patient_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  county TEXT NOT NULL,
  cancer_type TEXT NOT NULL,
  background TEXT NOT NULL DEFAULT '',
  communications TEXT NOT NULL DEFAULT 'in_app' CHECK(communications IN ('in_app','in_app_only_essential')),
  privacy_at TEXT NOT NULL
) STRICT;

CREATE TABLE doctor_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  county TEXT NOT NULL,
  specialty TEXT NOT NULL,
  hospital TEXT NOT NULL,
  registration TEXT NOT NULL,
  qualifications TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL CHECK(method IN ('online','physical','both')),
  rating REAL,
  rating_count INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE credential_reviews (
  id INTEGER PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES doctor_profiles(user_id),
  status TEXT NOT NULL CHECK(status IN ('pending','verified','rejected','suspended')),
  note TEXT NOT NULL DEFAULT '',
  reviewed_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX review_by_doctor ON credential_reviews(doctor_id, id DESC);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_by_user ON sessions(user_id);

CREATE TABLE assignments (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient_profiles(user_id),
  doctor_id INTEGER NOT NULL REFERENCES doctor_profiles(user_id),
  status TEXT NOT NULL CHECK(status IN ('pending','active','declined','closed','withdrawn')),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE UNIQUE INDEX one_primary ON assignments(patient_id) WHERE status = 'active';
CREATE UNIQUE INDEX one_request ON assignments(patient_id) WHERE status = 'pending';
CREATE INDEX assignments_by_doctor ON assignments(doctor_id, status);

CREATE TABLE consent_records (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient_profiles(user_id),
  doctor_id INTEGER NOT NULL REFERENCES doctor_profiles(user_id),
  granted INTEGER NOT NULL CHECK(granted IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX consent_by_pair ON consent_records(patient_id, doctor_id, id DESC);

CREATE TABLE medical_records (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient_profiles(user_id),
  name TEXT NOT NULL,
  mime TEXT NOT NULL CHECK(mime IN ('application/pdf','image/jpeg','image/png')),
  bytes BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX medical_records_by_patient ON medical_records(patient_id, id DESC);

CREATE TABLE availability (
  id INTEGER PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES doctor_profiles(user_id),
  method TEXT NOT NULL CHECK(method IN ('online','physical')),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL CHECK(ends_at > starts_at)
) STRICT;
CREATE INDEX availability_by_doctor ON availability(doctor_id, starts_at);

CREATE TABLE appointments (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient_profiles(user_id),
  doctor_id INTEGER NOT NULL REFERENCES doctor_profiles(user_id),
  slot_id INTEGER NOT NULL REFERENCES availability(id),
  proposed_by INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK(status IN ('pending','confirmed','declined','cancelled','completed')),
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE UNIQUE INDEX one_booking_per_slot ON appointments(slot_id) WHERE status IN ('pending','confirmed');
CREATE INDEX appointments_by_patient ON appointments(patient_id, status);
CREATE INDEX appointments_by_doctor ON appointments(doctor_id, status);

CREATE TABLE consultations (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient_profiles(user_id),
  doctor_id INTEGER NOT NULL REFERENCES doctor_profiles(user_id),
  summary TEXT NOT NULL,
  follow_up TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE prescriptions (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient_profiles(user_id),
  doctor_id INTEGER NOT NULL REFERENCES doctor_profiles(user_id),
  item TEXT NOT NULL,
  instructions TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE referrals (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient_profiles(user_id),
  doctor_id INTEGER NOT NULL REFERENCES doctor_profiles(user_id),
  target_id INTEGER NOT NULL REFERENCES doctor_profiles(user_id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','closed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(doctor_id <> target_id)
) STRICT;
CREATE UNIQUE INDEX one_open_referral ON referrals(patient_id, target_id) WHERE status IN ('pending','accepted');

CREATE TABLE symptom_entries (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient_profiles(user_id),
  description TEXT NOT NULL,
  severity INTEGER NOT NULL CHECK(severity BETWEEN 1 AND 10),
  occurred_on TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE treatment_events (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient_profiles(user_id),
  title TEXT NOT NULL,
  occurs_on TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  sender_id INTEGER NOT NULL REFERENCES users(id),
  recipient_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(sender_id <> recipient_id)
) STRICT;
CREATE INDEX messages_thread ON messages(sender_id, recipient_id, id);

CREATE TABLE notifications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  destination TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX notifications_by_user ON notifications(user_id, id DESC);

CREATE TABLE audit_events (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE complaints (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  category TEXT NOT NULL CHECK(category IN ('Access','Appointments','Privacy','Other')),
  summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_review','resolved')),
  response TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
INSERT INTO settings VALUES ('registration_open','true'), ('demo_label','Fictional demonstration data');
