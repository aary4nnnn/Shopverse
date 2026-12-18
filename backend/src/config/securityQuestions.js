/**
 * Fixed, platform-provided list of security questions a registrant chooses
 * from (FR-001). Single source of truth consumed by `authService` registration
 * validation and the `GET /api/auth/security-questions` endpoint
 * (contracts/api.md) — never persisted per-user beyond the chosen string.
 */
const SECURITY_QUESTIONS = [
  'What was the name of your first pet?',
  "What is your mother's maiden name?",
  'What was the name of your first school?',
  'In what city were you born?',
  'What was the make of your first car?',
  'What is your favourite childhood nickname?',
]

module.exports = SECURITY_QUESTIONS
