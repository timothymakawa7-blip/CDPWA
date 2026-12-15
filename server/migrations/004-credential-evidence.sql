ALTER TABLE credential_reviews ADD COLUMN submission_id INTEGER REFERENCES credential_reviews(id);
ALTER TABLE credential_reviews ADD COLUMN confirmation_reference TEXT;

CREATE TABLE credential_documents (
  id INTEGER PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES credential_reviews(id),
  name TEXT NOT NULL,
  mime TEXT NOT NULL CHECK(mime IN ('application/pdf','image/png','image/jpeg')),
  bytes BLOB NOT NULL CHECK(length(bytes) BETWEEN 1 AND 8388608),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX credential_documents_by_submission ON credential_documents(submission_id);

-- Keep historical decisions, but require evidence before restoring clinical access.
INSERT INTO credential_reviews (doctor_id,status,note)
SELECT v.doctor_id,'pending','Upload your professional credentials for review.'
FROM credential_reviews v
WHERE v.status = 'verified' AND v.id = (
  SELECT MAX(id) FROM credential_reviews WHERE doctor_id = v.doctor_id
);
