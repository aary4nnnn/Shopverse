import { useState } from 'react'
import { Home, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { AddressForm } from './AddressForm'
import { useAddresses } from '../../hooks/useAddresses'
import { useToast } from '../../hooks/useToast'
import { parseApiError } from '../../utilities/apiError'
import { EMPTY_ADDRESS, formatAddressLines, validateAddress } from '../../utilities/address'
import { cn } from '../../utilities/cn'

function AddressCard({ address, onEdit, onDelete, onMakeDefault, isBusy }) {
  return (
    <li
      className={cn(
        'rounded-xl border p-4 transition-colors',
        address.isDefault ? 'border-primary/40 bg-primary/5' : 'border-border bg-bg',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-muted">
            {address.type === 'billing' ? (
              <MapPin className="h-4 w-4" />
            ) : (
              <Home className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold text-text">
                {address.label || (address.type === 'billing' ? 'Billing address' : 'Shipping address')}
              </p>
              {address.isDefault && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  Default
                </span>
              )}
              <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium capitalize text-muted">
                {address.type}
              </span>
            </div>
            <address className="mt-1 text-sm not-italic leading-relaxed text-muted">
              {formatAddressLines(address).map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <Button variant="secondary" size="sm" onClick={() => onEdit(address)} disabled={isBusy}>
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </Button>
        {!address.isDefault && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onMakeDefault(address)}
            disabled={isBusy}
          >
            <Star className="h-3.5 w-3.5" />
            Make default
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDelete(address)}
          disabled={isBusy}
          className="ml-auto text-danger hover:bg-danger/10 hover:text-danger"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </Button>
      </div>
    </li>
  )
}

/** Saved shipping/billing addresses with full management (FR: address book). */
export function AddressBookTab() {
  const { addresses, isLoading, error, save, remove, makeDefault } = useAddresses()
  const toast = useToast()

  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_ADDRESS)
  const [formErrors, setFormErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)

  function openCreate() {
    setEditing({ id: null })
    setForm(EMPTY_ADDRESS)
    setFormErrors({})
    setFormError(null)
  }

  function openEdit(address) {
    setEditing(address)
    setForm({ ...EMPTY_ADDRESS, ...address })
    setFormErrors({})
    setFormError(null)
  }

  function setField(name, value) {
    setForm((current) => ({ ...current, [name]: value }))
    setFormErrors((current) => (current[name] ? { ...current, [name]: undefined } : current))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)

    const nextErrors = validateAddress(form)
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors)
      return
    }

    setIsSaving(true)

    try {
      await save(
        {
          label: form.label,
          fullName: form.fullName,
          street: form.street,
          city: form.city,
          state: form.state,
          postalCode: form.postalCode,
          type: form.type,
        },
        editing?.id ?? undefined,
      )
      toast.success(editing?.id ? 'Address updated' : 'Address saved')
      setEditing(null)
    } catch (requestError) {
      const { message, field } = parseApiError(requestError, 'Unable to save this address.')
      if (field) setFormErrors((current) => ({ ...current, [field]: message }))
      else setFormError(message)
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete() {
    const address = pendingDelete
    setPendingDelete(null)
    setBusyId(address.id)

    try {
      await remove(address.id)
      toast.success('Address removed')
    } catch (requestError) {
      toast.error(
        'Address not removed',
        parseApiError(requestError, 'Unable to remove this address.').message,
      )
    } finally {
      setBusyId(null)
    }
  }

  async function handleMakeDefault(address) {
    setBusyId(address.id)

    try {
      await makeDefault(address.id)
      toast.success('Default address updated')
    } catch (requestError) {
      toast.error(
        'Unable to update default',
        parseApiError(requestError, 'Please try again.').message,
      )
    } finally {
      setBusyId(null)
    }
  }

  if (isLoading) {
    return <p className="py-6 text-sm text-muted">Loading your addresses…</p>
  }

  if (error) {
    return <p className="py-6 text-sm text-danger">{error}</p>
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {addresses.length === 0
            ? 'No saved addresses yet.'
            : `${addresses.length} saved address${addresses.length === 1 ? '' : 'es'}. The default is pre-selected at checkout.`}
        </p>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add address
        </Button>
      </div>

      {addresses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
          <MapPin className="mx-auto h-6 w-6 text-muted" />
          <p className="mt-2 text-sm font-medium text-text">Save an address</p>
          <p className="mt-1 text-sm text-muted">
            Addresses you save here can be picked in one tap at checkout.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {addresses.map((address) => (
            <AddressCard
              key={address.id}
              address={address}
              onEdit={openEdit}
              onDelete={setPendingDelete}
              onMakeDefault={handleMakeDefault}
              isBusy={busyId === address.id}
            />
          ))}
        </ul>
      )}

      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit address' : 'Add a new address'}
        className="max-w-lg"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <AddressForm address={form} errors={formErrors} onChange={setField} showBookFields />

          {formError && <p className="text-sm font-medium text-danger">{formError}</p>}

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save address'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="Remove this address?"
      >
        <p className="text-sm text-muted">
          {pendingDelete && formatAddressLines(pendingDelete).join(', ')}
        </p>
        <p className="mt-2 text-sm text-muted">
          Orders already placed keep their own copy of the address.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPendingDelete(null)}>
            Keep it
          </Button>
          <Button variant="danger" onClick={handleDelete}>
            Remove
          </Button>
        </div>
      </Modal>
    </div>
  )
}
