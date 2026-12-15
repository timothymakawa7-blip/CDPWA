# Known limitations and production considerations

Tiba Oncology was designed for a fictional-data demonstration on one Windows computer or an explicitly enabled private LAN. A clinical deployment needs independent legal, clinical, privacy, and security review.

## Prototype boundaries

- Credential approvals and ratings are seeded or reviewed inside the demo. The platform does not query professional registration authorities.
- The consultation room demonstrates entry and appointment status. A video call, camera, microphone, external notifications, and emergency escalation are outside this implementation.
- Clinicians enter fictional notes and sample prescriptions manually. The application does not calculate diagnoses, doses, or treatment recommendations.
- Chart sharing grants an entire chart to a named clinician in an active care relationship. Withdrawal prevents subsequent chart and download requests. Files already downloaded remain under the recipient's control. Messages are limited to the current care team and the portal loads the most recent 150 per conversation.
- SQLite runs in a single-process architecture. The current upload checks examine the file type and basic structure and force attachment downloads. Malware scanning, sanitization, encryption at rest, high availability, and retention enforcement require production infrastructure.
- Operational audit events are stored locally with a recent-event view. A database owner can modify the file. In-app updates refresh on focus and at a periodic interval. Support cases are handled locally.
- Public registration collects an acknowledgement and requires no email verification. The demo offers no password reset, MFA, external identity integration, clinical interoperability, or hospital endorsement.

## Production review

- Remove or replace every seeded demo identity and sample credential. Add verified registration, secure account recovery, MFA for privileged accounts, session lifecycle controls, and a documented process for onboarding and terminating access.
- Have institutional staff verify clinical credentials directly with the relevant professional authorities. Define prescribing privileges, ownership of referrals, emergency workflows, responsibilities for follow-up, and clinical safety review.
- Use TLS, encryption for databases, files and backups, managed access to encryption keys, restricted service accounts, file scanning, and segregated operational and clinical environments. Exercise backup restoration and define recovery objectives, emergency access procedures, and incident response. Have an independent team review security and verify data access, uploads, and deployment configuration.
- With Kenyan counsel and the institution's privacy lead, assess lawful basis, controller and processor roles, registration, a data protection impact assessment, access and correction requests, breach response, retention, and any cross-border processing. Review applicable obligations under the Data Protection Act and consult the regulator’s health data and DPIA guidance. [ODPC data protection laws](https://www.odpc.go.ke/data-protection-laws-kenya/) · [ODPC guidance notes](https://odpc.go.ke/guidelines-2/index.html)
- Assess how the Digital Health Act and current subsidiary legislation apply to the intended institution, including certification and health information exchange where relevant. Confirm current legal status and implementation requirements with qualified Kenyan advisers and the Digital Health Agency before using patient data. [Kenya Law legislation](https://kenyalaw.org/legislation/?page=2) · [Digital Health Data Exchange Regulations](https://new.kenyalaw.org/akn/ke/act/ln/2025/77/eng%402025-04-11/source)

The domain routes and migrations provide a starting point for a more durable deployment. A migration should preserve foreign keys and access boundaries and exercise existing permission and workflow tests against the replacement storage layer.
