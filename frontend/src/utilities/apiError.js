/**
 * Normalizes an Axios failure into the `{ message, field }` shape the UI
 * needs, reading the `{ error: { code, message, field } }` envelope the API
 * returns (contracts/api.md).
 */
export function parseApiError(error, fallback = 'Something went wrong. Please try again.') {
  const payload = error?.response?.data?.error

  return {
    message: payload?.message || error?.message || fallback,
    field: payload?.field ?? null,
    code: payload?.code ?? null,
  }
}
