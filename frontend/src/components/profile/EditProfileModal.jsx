import { useState } from 'react'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import { parseApiError } from '../../utilities/apiError'

const NAME_MIN = 2
const NAME_MAX = 60
const AVATAR_MAX = 500
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate({ name, avatarUrl, email }, emailChanged, currentPassword) {
  const errors = {}
  const trimmedName = name.trim()
  if (trimmedName.length < NAME_MIN || trimmedName.length > NAME_MAX) {
    errors.name = `Name must be between ${NAME_MIN} and ${NAME_MAX} characters`
  }

  const trimmedEmail = email.trim()
  if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = 'Enter a valid email address'
  }

  if (emailChanged && !currentPassword) {
    errors.currentPassword = 'Enter your current password to change your email'
  }

  const trimmedAvatar = avatarUrl.trim()
  if (trimmedAvatar) {
    let isHttp
    try {
      isHttp = ['http:', 'https:'].includes(new URL(trimmedAvatar).protocol)
    } catch {
      isHttp = false
    }
    if (!isHttp || trimmedAvatar.length > AVATAR_MAX) {
      errors.avatarUrl = 'Enter a valid http or https image URL'
    }
  }

  return errors
}

/** Edits the signed-in customer's display name, email and optional avatar image URL. Mount it only while open. */
export function EditProfileModal({ onClose, user, onSave }) {
  const [draft, setDraft] = useState(() => ({
    name: user?.name || '',
    email: user?.email || '',
    avatarUrl: user?.avatarUrl || '',
  }))
  const [currentPassword, setCurrentPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [isSaving, setIsSaving] = useState(false)

  const emailChanged = draft.email.trim().toLowerCase() !== (user?.email || '').toLowerCase()

  async function handleSubmit(event) {
    event.preventDefault()
    const validation = validate(draft, emailChanged, currentPassword)
    setErrors(validation)
    setFormError(null)
    if (Object.keys(validation).length) return

    setIsSaving(true)
    try {
      const payload = {
        name: draft.name.trim(),
        email: draft.email.trim(),
        avatarUrl: draft.avatarUrl.trim(),
      }
      if (emailChanged) payload.currentPassword = currentPassword
      await onSave(payload)
      onClose()
    } catch (requestError) {
      const parsed = parseApiError(requestError, 'We could not update your profile.')
      if (parsed.field) {
        setErrors({ [parsed.field]: parsed.message })
      } else {
        setFormError(parsed.message)
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} title="Edit profile">
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <Input
          label="Display name"
          value={draft.name}
          maxLength={NAME_MAX}
          onChange={(event) => setDraft((d) => ({ ...d, name: event.target.value }))}
          error={errors.name}
          autoComplete="name"
        />
        <Input
          label="Email"
          type="email"
          value={draft.email}
          onChange={(event) => setDraft((d) => ({ ...d, email: event.target.value }))}
          error={errors.email}
          autoComplete="email"
        />
        {emailChanged && (
          <Input
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            error={errors.currentPassword}
            autoComplete="current-password"
            hint="Required to confirm an email change."
          />
        )}
        <Input
          label="Avatar image URL"
          type="url"
          placeholder="https://example.com/photo.jpg"
          value={draft.avatarUrl}
          maxLength={AVATAR_MAX}
          onChange={(event) => setDraft((d) => ({ ...d, avatarUrl: event.target.value }))}
          error={errors.avatarUrl}
          hint="Leave empty to use your initials."
        />
        {formError && <p className="text-sm text-danger">{formError}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving}>
            {isSaving ? 'Saving…' : 'Save profile'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
