import apiClient from './apiClient'

export async function fetchSecurityQuestions() {
  const { data } = await apiClient.get('/auth/security-questions')
  return data.questions
}

export async function registerUser(payload) {
  const { data } = await apiClient.post('/auth/register', payload)
  return data
}

export async function loginUser({ email, password }) {
  const { data } = await apiClient.post('/auth/login', { email, password })
  return data
}

export async function logoutUser() {
  const { data } = await apiClient.post('/auth/logout')
  return data
}

export async function fetchCurrentUser() {
  const { data } = await apiClient.get('/auth/me')
  return data
}

export async function fetchRecoveryQuestion(email) {
  const { data } = await apiClient.get('/auth/security-question', { params: { email } })
  return data
}

export async function recoverUserPassword(payload) {
  const { data } = await apiClient.post('/auth/recover', payload)
  return data
}

export async function updateProfile(payload) {
  const { data } = await apiClient.patch('/auth/me', payload)
  return data
}

export async function changePassword(payload) {
  const { data } = await apiClient.post('/auth/change-password', payload)
  return data
}
