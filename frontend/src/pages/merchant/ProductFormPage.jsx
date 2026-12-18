import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import { PageHeader } from '../../components/merchant/PageHeader'
import { AlertIcon, ArrowLeftIcon, BoxIcon } from '../../components/ui/icons'
import {
  createProduct,
  fetchMyProduct,
  updateProduct,
} from '../../services/productApi'
import { parseApiError } from '../../utilities/apiError'
import { formatCategory, formatCurrency } from '../../utilities/format'

const CATEGORY_SUGGESTIONS = [
  'Accessories',
  'Apparel',
  'Books',
  'Electronics',
  'Home',
  'Lighting',
  'Outdoors',
  'Sports',
  'Toys',
]

const EMPTY_FORM = {
  name: '',
  description: '',
  price: '',
  category: '',
  brand: '',
  stock: '',
  imageUrl: '',
}

const NAME_MAX = 120
const BRAND_MAX = 60
const DESCRIPTION_MIN = 10
const DESCRIPTION_MAX = 2000
// Mirrors productService's image-format/size guard (FR-027): the URL's
// extension stands in for "format" and its length stands in for "size"
// since images are referenced by URL rather than uploaded as binary data.
const APPROVED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg']
const MAX_IMAGE_URL_LENGTH = 2048

function hasApprovedImageExtension(url) {
  try {
    const { pathname } = new URL(url)
    const lowerPath = pathname.toLowerCase()
    return APPROVED_IMAGE_EXTENSIONS.some((extension) => lowerPath.endsWith(extension))
  } catch {
    return false
  }
}

/** Client-side mirror of productService.validateProductInput (FR-018–FR-020). */
function validate(form) {
  const errors = {}

  const name = form.name.trim()
  if (name.length < 2 || name.length > NAME_MAX) {
    errors.name = `Name must be between 2 and ${NAME_MAX} characters.`
  }

  const description = form.description.trim()
  if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) {
    errors.description = `Description must be between ${DESCRIPTION_MIN} and ${DESCRIPTION_MAX} characters.`
  }

  const price = Number(form.price)
  if (form.price === '' || !Number.isFinite(price) || price < 0) {
    errors.price = 'Enter a price of 0 or more.'
  }

  if (!form.category.trim()) {
    errors.category = 'Category is required.'
  }

  if (form.brand.trim().length > BRAND_MAX) {
    errors.brand = `Brand must be ${BRAND_MAX} characters or fewer.`
  }

  const stock = Number(form.stock)
  if (form.stock === '' || !Number.isInteger(stock) || stock < 0) {
    errors.stock = 'Stock must be a whole number of 0 or more.'
  }

  const imageUrl = form.imageUrl.trim()
  if (imageUrl) {
    if (!/^https?:\/\/\S+$/i.test(imageUrl)) {
      errors.imageUrl = 'Enter a valid http(s) image URL.'
    } else if (imageUrl.length > MAX_IMAGE_URL_LENGTH) {
      errors.imageUrl = `Image URL must be ${MAX_IMAGE_URL_LENGTH} characters or fewer.`
    } else if (!hasApprovedImageExtension(imageUrl)) {
      errors.imageUrl = 'Image URL must end in .jpg, .jpeg, .png, .gif, .webp, or .svg.'
    }
  }

  return errors
}

function FormSection({ title, description, children }) {
  return (
    <section className="rounded-xl border border-border bg-bg p-4 shadow-card sm:p-6">
      <div className="mb-5">
        <h2 className="text-sm font-semibold text-text">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

/**
 * Create/edit form for a merchant's own product. Edit mode hydrates from
 * `GET /api/products/mine/:id`, so only the owning merchant can load it
 * (FR-022); the server re-validates every field on submit.
 */
export function ProductFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const [form, setForm] = useState(EMPTY_FORM)
  const [product, setProduct] = useState(null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [isLoading, setIsLoading] = useState(isEdit)
  const [isSaving, setIsSaving] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    if (!isEdit) return undefined
    let cancelled = false

    async function load() {
      try {
        const data = await fetchMyProduct(id)
        if (cancelled) return

        setProduct(data)
        setForm({
          name: data.name ?? '',
          description: data.description ?? '',
          price: String(data.price ?? ''),
          category: formatCategory(data.category),
          brand: data.brand ?? '',
          stock: String(data.stock ?? ''),
          imageUrl: data.imageUrl ?? '',
        })
      } catch (requestError) {
        if (!cancelled) {
          setFormError(parseApiError(requestError, 'Unable to load this product.').message)
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [id, isEdit])

  const previewPrice = useMemo(() => {
    const price = Number(form.price)
    return Number.isFinite(price) && form.price !== '' ? formatCurrency(price) : '—'
  }, [form.price])

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current))
    if (field === 'imageUrl') setImageFailed(false)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)

    const nextErrors = validate(form)
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      category: form.category.trim(),
      brand: form.brand.trim(),
      stock: Number(form.stock),
      imageUrl: form.imageUrl.trim(),
    }

    setIsSaving(true)

    try {
      if (isEdit) {
        await updateProduct(id, payload)
      } else {
        await createProduct(payload)
      }
      navigate('/merchant/products')
    } catch (requestError) {
      const { message, field } = parseApiError(requestError, 'Unable to save this product.')
      if (field) {
        setErrors((current) => ({ ...current, [field]: message }))
      } else {
        setFormError(message)
      }
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-surface" />
        <div className="h-72 animate-pulse rounded-xl bg-surface" />
      </div>
    )
  }

  const showPreviewImage = form.imageUrl.trim() && !imageFailed

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <Link
        to="/merchant/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-text"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Back to products
      </Link>

      <PageHeader
        title={isEdit ? 'Edit product' : 'New product'}
        description={
          isEdit
            ? 'Update the details customers see on your storefront.'
            : 'Add a product to your catalogue. You can edit or archive it later.'
        }
        actions={
          product && (
            <Badge tone={product.isActive ? 'primary' : 'neutral'}>
              {product.isActive ? 'Active' : 'Archived'}
            </Badge>
          )
        }
      />

      {formError && (
        <div className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger">
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <FormSection title="Details" description="How your product appears in the catalogue.">
            <Input
              label="Product name"
              value={form.name}
              onChange={(event) => setField('name', event.target.value)}
              error={errors.name}
              placeholder="e.g. Aurora Desk Lamp"
              maxLength={NAME_MAX}
              required
            />
            <Textarea
              label="Description"
              rows={6}
              value={form.description}
              onChange={(event) => setField('description', event.target.value)}
              error={errors.description}
              hint={`${form.description.trim().length}/${DESCRIPTION_MAX} characters`}
              placeholder="Describe the materials, dimensions and what makes this product worth buying."
              required
            />
            <Input
              label="Category"
              list="product-category-suggestions"
              value={form.category}
              onChange={(event) => setField('category', event.target.value)}
              error={errors.category}
              hint="Used for catalogue filtering. Pick a suggestion or type your own."
              placeholder="e.g. Lighting"
              required
            />
            <datalist id="product-category-suggestions">
              {CATEGORY_SUGGESTIONS.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
            <Input
              label="Brand"
              value={form.brand}
              onChange={(event) => setField('brand', event.target.value)}
              error={errors.brand}
              hint="Optional. Shoppers can filter the catalogue by brand."
              placeholder="e.g. Aurora Studio"
              maxLength={BRAND_MAX}
            />
          </FormSection>

          <FormSection title="Pricing & inventory" description="Shown to customers at checkout.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Price"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.price}
                onChange={(event) => setField('price', event.target.value)}
                error={errors.price}
                leading="$"
                placeholder="0.00"
                required
              />
              <Input
                label="Stock on hand"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={form.stock}
                onChange={(event) => setField('stock', event.target.value)}
                error={errors.stock}
                hint="Zero stock shows as out of stock."
                placeholder="0"
                required
              />
            </div>
          </FormSection>

          <FormSection title="Media" description="An optional image URL for the product.">
            <Input
              label="Image URL"
              type="url"
              value={form.imageUrl}
              onChange={(event) => setField('imageUrl', event.target.value)}
              error={errors.imageUrl}
              hint="Must be a public http(s) link ending in .jpg, .png, .gif, .webp, or .svg."
              placeholder="https://example.com/product.jpg"
            />
          </FormSection>
        </div>

        <aside className="lg:sticky lg:top-24 lg:h-fit">
          <div className="rounded-xl border border-border bg-bg p-4 shadow-card sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Storefront preview
            </p>

            <div className="mt-4 overflow-hidden rounded-lg border border-border">
              {showPreviewImage ? (
                <img
                  src={form.imageUrl.trim()}
                  alt=""
                  onError={() => setImageFailed(true)}
                  className="h-40 w-full object-cover"
                />
              ) : (
                <div className="flex h-40 w-full flex-col items-center justify-center gap-1.5 bg-surface text-muted">
                  <BoxIcon className="h-6 w-6" />
                  <span className="text-xs">No image</span>
                </div>
              )}
              <div className="space-y-1.5 p-3">
                <p className="truncate text-sm font-medium text-text">
                  {form.name.trim() || 'Product name'}
                </p>
                <p className="text-xs text-muted">
                  {form.category.trim() || 'Category'}
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-base font-semibold text-text">{previewPrice}</span>
                  {form.stock !== '' && Number(form.stock) === 0 ? (
                    <Badge tone="danger">Out of stock</Badge>
                  ) : (
                    <Badge tone="success">In stock</Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <Button type="submit" size="lg" disabled={isSaving}>
                {isSaving ? 'Saving…' : isEdit ? 'Save changes' : 'Create product'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => navigate('/merchant/products')}
                disabled={isSaving}
              >
                Cancel
              </Button>
            </div>
          </div>
        </aside>
      </form>
    </div>
  )
}
