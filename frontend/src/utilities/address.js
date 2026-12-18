/** Shared shape for both the checkout form and the saved address book. */
export const ADDRESS_FIELDS = [
  { name: 'fullName', label: 'Full name', placeholder: 'Ada Lovelace', span: 2 },
  { name: 'street', label: 'Street address', placeholder: '12 Analytical Way', span: 2 },
  { name: 'city', label: 'City', placeholder: 'London', span: 1 },
  { name: 'state', label: 'State / region', placeholder: 'Greater London', span: 1 },
  { name: 'postalCode', label: 'Postal code', placeholder: 'E1 6AN', span: 1 },
]

export const EMPTY_ADDRESS = {
  label: '',
  fullName: '',
  street: '',
  city: '',
  state: '',
  postalCode: '',
  type: 'shipping',
}

/** Client-side mirror of addressService.validateAddressInput. */
export function validateAddress(address = {}) {
  const errors = {}

  for (const field of ADDRESS_FIELDS) {
    if (String(address[field.name] ?? '').trim().length < 2) {
      errors[field.name] = `${field.label} is required.`
    }
  }

  return errors
}

/** Strips book-keeping fields down to what `POST /api/orders` accepts. */
export function toShippingAddress(address = {}) {
  return {
    fullName: address.fullName,
    street: address.street,
    city: address.city,
    state: address.state,
    postalCode: address.postalCode,
  }
}

export function formatAddressLines(address = {}) {
  return [
    address.fullName,
    address.street,
    [address.city, address.state].filter(Boolean).join(', '),
    address.postalCode,
  ].filter(Boolean)
}

export function formatAddressSummary(address = {}) {
  return formatAddressLines(address).join(' · ')
}
