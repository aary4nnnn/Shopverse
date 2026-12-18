const addressService = require('../../src/services/addressService')

const { validateAddressInput } = addressService

const VALID = {
  fullName: 'Ada Lovelace',
  street: '12 Analytical Way',
  city: 'London',
  state: 'Greater London',
  postalCode: 'E1 6AN',
}

describe('addressService.validateAddressInput', () => {
  it('trims and returns every required field', () => {
    const result = validateAddressInput({ ...VALID, fullName: '  Ada Lovelace  ' })

    expect(result).toMatchObject({ ...VALID, fullName: 'Ada Lovelace' })
  })

  it('rejects a field shorter than two characters, naming the field', () => {
    expect(() => validateAddressInput({ ...VALID, city: 'L' })).toThrowError(
      expect.objectContaining({ statusCode: 400, field: 'city' }),
    )
  })

  it('rejects an over-long field', () => {
    expect(() => validateAddressInput({ ...VALID, street: 'x'.repeat(121) })).toThrowError(
      expect.objectContaining({ statusCode: 400, field: 'street' }),
    )
  })

  it('skips absent fields when partial, but still validates present ones', () => {
    expect(validateAddressInput({ city: 'Bath' }, { partial: true })).toEqual({ city: 'Bath' })
    expect(() => validateAddressInput({ city: 'B' }, { partial: true })).toThrowError(
      expect.objectContaining({ field: 'city' }),
    )
  })

  it('defaults nothing but accepts the known address types', () => {
    expect(validateAddressInput({ ...VALID, type: 'Billing' }).type).toBe('billing')
    expect(() => validateAddressInput({ ...VALID, type: 'warehouse' })).toThrowError(
      expect.objectContaining({ field: 'type' }),
    )
  })

  it('rejects a label over the length cap', () => {
    expect(validateAddressInput({ ...VALID, label: ' Home ' }).label).toBe('Home')
    expect(() => validateAddressInput({ ...VALID, label: 'x'.repeat(41) })).toThrowError(
      expect.objectContaining({ field: 'label' }),
    )
  })
})
