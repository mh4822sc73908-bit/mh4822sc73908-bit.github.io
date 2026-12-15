'use strict';
module.exports = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS import_batches (
  id INTEGER PRIMARY KEY, tag TEXT NOT NULL, filename TEXT, file_sha256 TEXT, status TEXT NOT NULL,
  stats_json TEXT, preview_json TEXT, created_by INTEGER, created_at TEXT, applied_at TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS ux_batch_file ON import_batches(file_sha256) WHERE status='applied';

CREATE TABLE IF NOT EXISTS schools (
  ministry_no TEXT PRIMARY KEY,              -- نص ومفتاح فريد
  seq INTEGER, name TEXT NOT NULL, region TEXT, city TEXT, central_school TEXT,
  students_expected INTEGER, devices_allocated INTEGER, principal_name TEXT,
  phone_enc TEXT, phone_blind TEXT, phone_last TEXT,
  delivery_method TEXT, delivery_due TEXT, delivery_due_end TEXT, lat REAL, lon REAL, notes TEXT,
  batch_id INTEGER REFERENCES import_batches(id), batch_tag TEXT,
  card_confirmed_at TEXT, card_confirmed_by INTEGER, first_login_at TEXT,
  created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS school_history (
  id INTEGER PRIMARY KEY, ministry_no TEXT, field TEXT, old_value TEXT, new_value TEXT, source TEXT, by_user INTEGER, at TEXT);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, role TEXT NOT NULL,
  display_name TEXT, school_no TEXT REFERENCES schools(ministry_no), central_school TEXT,
  password_hash TEXT, initial_password_active INTEGER NOT NULL DEFAULT 0, initial_expires TEXT,
  must_change INTEGER NOT NULL DEFAULT 0, can_reveal INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0, locked_until TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), stage TEXT NOT NULL,
  csrf TEXT, created_at TEXT, expires_at TEXT);
CREATE TABLE IF NOT EXISTS otp_challenges (
  id INTEGER PRIMARY KEY, user_id INTEGER, school_no TEXT, session_hash TEXT, purpose TEXT,
  code_hash TEXT, session_info TEXT, expires_at TEXT, attempts INTEGER DEFAULT 0, used_at TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS manual_activations (
  id INTEGER PRIMARY KEY, school_no TEXT, code_hash TEXT, reference TEXT NOT NULL, issued_by INTEGER,
  expires_at TEXT, used_at TEXT, created_at TEXT, attempts INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS recovery_tokens (
  id INTEGER PRIMARY KEY, user_id INTEGER, token_hash TEXT, expires_at TEXT, used_at TEXT);

CREATE TABLE IF NOT EXISTS contact_log (
  id INTEGER PRIMARY KEY, school_no TEXT NOT NULL, staff_id INTEGER, attempted_at TEXT, channel TEXT,
  result TEXT NOT NULL, notes TEXT, followup_at TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS whatsapp_events (
  id INTEGER PRIMARY KEY, school_no TEXT NOT NULL, kind TEXT NOT NULL, by_user INTEGER, message_sha TEXT,
  source TEXT, provider_ref TEXT, at TEXT);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, version TEXT NOT NULL, title TEXT, url TEXT, file_name TEXT,
  body TEXT, origin TEXT, status TEXT NOT NULL, requires_reack INTEGER DEFAULT 1,
  created_by INTEGER, created_at TEXT, published_by INTEGER, published_at TEXT);
CREATE TABLE IF NOT EXISTS acknowledgements (
  id INTEGER PRIMARY KEY, school_no TEXT NOT NULL, doc_kind TEXT NOT NULL, doc_id INTEGER, doc_version TEXT,
  principal_name TEXT, school_name TEXT, user_id INTEGER, statement TEXT, at TEXT);

CREATE TABLE IF NOT EXISTS corrections (
  id INTEGER PRIMARY KEY, school_no TEXT, field TEXT, current_value TEXT, requested_value TEXT, reason TEXT,
  status TEXT DEFAULT 'pending', resolution TEXT, resolved_by INTEGER, resolved_at TEXT, created_by INTEGER, created_at TEXT);

CREATE TABLE IF NOT EXISTS drafts (school_no TEXT, section TEXT, data_json TEXT, saved_at TEXT, PRIMARY KEY (school_no, section));
CREATE TABLE IF NOT EXISTS sections (
  school_no TEXT, section TEXT, status TEXT NOT NULL DEFAULT 'draft', return_reason TEXT,
  submitted_at TEXT, reviewed_by INTEGER, reviewed_at TEXT, version INTEGER DEFAULT 0, meta_json TEXT,
  PRIMARY KEY (school_no, section));

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY, school_no TEXT NOT NULL, full_name TEXT NOT NULL, civil_enc TEXT NOT NULL,
  civil_blind TEXT NOT NULL UNIQUE, civil_last4 TEXT, grade TEXT, section TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS teachers (
  id INTEGER PRIMARY KEY, school_no TEXT NOT NULL, name TEXT NOT NULL, specialty TEXT, weekly_load INTEGER,
  remote_role TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS teacher_assignments (
  id INTEGER PRIMARY KEY, teacher_id INTEGER REFERENCES teachers(id) ON DELETE CASCADE, school_no TEXT,
  subject TEXT, grade TEXT, section TEXT, periods INTEGER);
CREATE TABLE IF NOT EXISTS deficits (
  id INTEGER PRIMARY KEY, school_no TEXT NOT NULL, subject TEXT, grade TEXT, section TEXT, weekly_periods INTEGER,
  beneficiaries INTEGER, notes TEXT, created_at TEXT);

CREATE TABLE IF NOT EXISTS hr_items (
  id INTEGER PRIMARY KEY, school_no TEXT NOT NULL, item_type TEXT NOT NULL, item_key TEXT NOT NULL,
  snapshot_json TEXT, snapshot_sha TEXT, status TEXT NOT NULL DEFAULT 'pending', reason TEXT, reviewer TEXT,
  reviewer_id INTEGER, reviewed_at TEXT, reference TEXT, source TEXT, doc_name TEXT, doc_path TEXT, round INTEGER DEFAULT 1,
  superseded INTEGER DEFAULT 0, created_at TEXT);

CREATE TABLE IF NOT EXISTS device_batches (
  id INTEGER PRIMARY KEY, school_no TEXT NOT NULL, received_at TEXT, receiver TEXT, qty_received INTEGER,
  qty_ok INTEGER, qty_damaged INTEGER, record_ref TEXT, notes TEXT, created_by INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS followups (
  id INTEGER PRIMARY KEY, school_no TEXT, kind TEXT, details TEXT, owner TEXT, due TEXT, status TEXT DEFAULT 'open',
  created_at TEXT, closed_at TEXT);
CREATE TABLE IF NOT EXISTS equipment (
  school_no TEXT, item TEXT, status TEXT, owner TEXT, due TEXT, notes TEXT, updated_at TEXT, PRIMARY KEY (school_no, item));
CREATE TABLE IF NOT EXISTS connection_tests (
  id INTEGER PRIMARY KEY, school_no TEXT, result TEXT, details TEXT, by_user INTEGER, at TEXT);

CREATE TABLE IF NOT EXISTS approvals (
  id INTEGER PRIMARY KEY, school_no TEXT, status TEXT, by_user INTEGER, at TEXT, reason TEXT);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY, audience TEXT, school_no TEXT, message TEXT, at TEXT, read_at TEXT);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY, name TEXT, path TEXT, mime TEXT, size INTEGER, by_user INTEGER, school_no TEXT, purpose TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, n INTEGER, reset_at INTEGER);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY, at TEXT NOT NULL, user_id INTEGER, role TEXT, action TEXT NOT NULL, school_no TEXT,
  details TEXT, ip TEXT);
`;
