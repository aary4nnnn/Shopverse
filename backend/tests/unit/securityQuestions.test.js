const SECURITY_QUESTIONS = require('../../src/config/securityQuestions')

describe('securityQuestions', () => {
  it('exports a non-empty array of unique, non-blank strings', () => {
    expect(Array.isArray(SECURITY_QUESTIONS)).toBe(true)
    expect(SECURITY_QUESTIONS.length).toBeGreaterThan(0)

    for (const question of SECURITY_QUESTIONS) {
      expect(typeof question).toBe('string')
      expect(question.trim().length).toBeGreaterThan(0)
    }

    expect(new Set(SECURITY_QUESTIONS).size).toBe(SECURITY_QUESTIONS.length)
  })
})
