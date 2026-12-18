/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

import { Button } from '../../src/components/ui/Button'
import { Input } from '../../src/components/ui/Input'
import { Badge } from '../../src/components/ui/Badge'
import { Card } from '../../src/components/ui/Card'
import { Modal } from '../../src/components/ui/Modal'
import { QuantityStepper } from '../../src/components/cart/QuantityStepper'
import { ProductCard, ProductImage, StockBadge } from '../../src/components/catalogue/ProductCard'
import { OrderStatusBadge } from '../../src/components/orders/OrderStatusBadge'
import { AnnouncementBar } from '../../src/components/layout/AnnouncementBar'
import { SiteFooter } from '../../src/components/layout/SiteFooter'
import { TrustBar } from '../../src/components/home/TrustBar'
import { formatCategory, formatCurrency, formatNumber } from '../../src/utilities/format'
import { parseApiError } from '../../src/utilities/apiError'
import { cn } from '../../src/utilities/cn'

const PRODUCT = {
  id: 'p1',
  name: 'Studio Wireless Headphones',
  description: 'Over-ear ANC headphones.',
  price: 249,
  category: 'electronics',
  imageUrl: 'https://cdn.example.com/headphones.png',
  stock: 12,
  isActive: true,
  averageRating: 4.8,
}

function withRouter(ui) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('Button', () => {
  afterEach(cleanup)

  it('fires its click handler', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()

    render(<Button onClick={onClick}>Save</Button>)
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('does not fire while disabled', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()

    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    )
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(onClick).not.toHaveBeenCalled()
  })

  it('defaults to type="button" so it never submits a form by accident', () => {
    render(<Button>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button')
  })

  it('submits when explicitly typed as submit', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((event) => event.preventDefault())

    render(
      <form onSubmit={onSubmit}>
        <Button type="submit">Go</Button>
      </form>,
    )
    await user.click(screen.getByRole('button', { name: 'Go' }))

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})

describe('Input', () => {
  afterEach(cleanup)

  it('links its label to the control and reports typed values', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    render(<Input label="Email" onChange={onChange} />)
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')

    expect(onChange).toHaveBeenCalled()
    expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com')
  })

  it('exposes an error message through aria-invalid and aria-describedby', () => {
    render(<Input label="Email" error="Email is required" />)

    const field = screen.getByLabelText('Email')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Email is required')).toBeInTheDocument()
    expect(field.getAttribute('aria-describedby')).toBe(
      screen.getByText('Email is required').getAttribute('id'),
    )
  })

  it('shows the hint only while there is no error', () => {
    const { rerender } = render(<Input label="Email" hint="We never share it" />)
    expect(screen.getByText('We never share it')).toBeInTheDocument()

    rerender(<Input label="Email" hint="We never share it" error="Bad email" />)
    expect(screen.queryByText('We never share it')).not.toBeInTheDocument()
    expect(screen.getByText('Bad email')).toBeInTheDocument()
  })
})

describe('Badge and StockBadge', () => {
  afterEach(cleanup)

  it('renders its children', () => {
    render(<Badge tone="success">Delivered</Badge>)
    expect(screen.getByText('Delivered')).toBeInTheDocument()
  })

  it('flags stock state from the real stock number', () => {
    const { rerender } = render(<StockBadge stock={3} />)
    expect(screen.getByText('In Stock')).toBeInTheDocument()

    rerender(<StockBadge stock={0} />)
    expect(screen.getByText('Out Of Stock')).toBeInTheDocument()
  })
})

describe('Card', () => {
  afterEach(cleanup)

  it('renders children and forwards DOM props', () => {
    render(
      <Card data-testid="panel" hoverable>
        Inside
      </Card>,
    )

    expect(screen.getByTestId('panel')).toHaveTextContent('Inside')
  })
})

describe('Modal', () => {
  afterEach(cleanup)

  it('renders nothing while closed', () => {
    render(
      <Modal isOpen={false} title="Confirm">
        Body
      </Modal>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders an accessible dialog when open and locks background scroll', () => {
    render(
      <Modal isOpen title="Confirm archive">
        Body
      </Modal>,
    )

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleName('Confirm archive')
    expect(document.body.style.overflow).toBe('hidden')
  })

  it('closes on Escape and on backdrop click but not on content click', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    render(
      <Modal isOpen title="Confirm" onClose={onClose}>
        <button type="button">Inner</button>
      </Modal>,
    )

    await user.click(screen.getByRole('button', { name: 'Inner' }))
    expect(onClose).not.toHaveBeenCalled()

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('presentation'))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('restores background scroll after unmounting', () => {
    const { unmount } = render(
      <Modal isOpen title="Confirm">
        Body
      </Modal>,
    )

    unmount()
    expect(document.body.style.overflow).toBe('')
  })
})

describe('QuantityStepper', () => {
  afterEach(cleanup)

  it('increments and decrements through its onChange handler', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    render(<QuantityStepper quantity={2} max={5} label="Lamp" onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: 'Increase quantity of Lamp' }))
    expect(onChange).toHaveBeenLastCalledWith(3, expect.anything())

    await user.click(screen.getByRole('button', { name: 'Decrease quantity of Lamp' }))
    expect(onChange).toHaveBeenLastCalledWith(1, expect.anything())
  })

  it('never offers a quantity above available stock', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    render(<QuantityStepper quantity={5} max={5} label="Lamp" onChange={onChange} />)

    const increase = screen.getByRole('button', { name: 'Increase quantity of Lamp' })
    expect(increase).toBeDisabled()

    await user.click(increase)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('stops at the default minimum of one', () => {
    render(<QuantityStepper quantity={1} max={5} label="Lamp" onChange={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Decrease quantity of Lamp' })).toBeDisabled()
  })

  it('allows decrementing to zero when minQuantity is 0', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    render(
      <QuantityStepper quantity={1} max={5} minQuantity={0} label="Lamp" onChange={onChange} />,
    )

    await user.click(screen.getByRole('button', { name: 'Decrease quantity of Lamp' }))
    expect(onChange).toHaveBeenLastCalledWith(0, expect.anything())
  })

  it('disables both controls while a request is in flight', () => {
    render(<QuantityStepper quantity={2} max={9} label="Lamp" disabled onChange={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Increase quantity of Lamp' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Decrease quantity of Lamp' })).toBeDisabled()
  })
})

describe('ProductCard', () => {
  afterEach(cleanup)

  it('renders the price, category and a link to the detail page', () => {
    withRouter(<ProductCard product={PRODUCT} />)

    expect(screen.getByRole('link', { name: 'Studio Wireless Headphones' })).toHaveAttribute(
      'href',
      '/products/p1',
    )
    expect(screen.getByText('$249.00')).toBeInTheDocument()
    expect(screen.getByText('Electronics')).toBeInTheDocument()
    expect(screen.getByText('In Stock')).toBeInTheDocument()
  })

  it('falls back to a placeholder when the image fails to load', () => {
    withRouter(<ProductImage product={PRODUCT} />)

    const image = screen.getByRole('img', { name: 'Studio Wireless Headphones' })
    fireEvent.error(image)

    expect(
      screen.getByRole('img', { name: /no image available/ }),
    ).toBeInTheDocument()
  })
})

describe('OrderStatusBadge', () => {
  afterEach(cleanup)

  it('maps backend statuses to customer-facing labels', () => {
    const { rerender } = render(<OrderStatusBadge status="Placed" />)
    expect(screen.getByText('Confirmed')).toBeInTheDocument()

    rerender(<OrderStatusBadge status="Cancelled" />)
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
  })

  it('falls back to the raw status for an unknown value', () => {
    render(<OrderStatusBadge status="Quantum" />)
    expect(screen.getByText('Quantum')).toBeInTheDocument()
  })
})

describe('Navigation chrome', () => {
  afterEach(cleanup)

  it('announces the shipping, returns and payment promises', () => {
    withRouter(<AnnouncementBar />)

    expect(screen.getByText(/Free shipping/)).toBeInTheDocument()
    expect(screen.getByText(/returns/i)).toBeInTheDocument()
    expect(screen.getByText(/Secure payments/)).toBeInTheDocument()
  })

  it('renders footer navigation columns and payment methods', () => {
    withRouter(<SiteFooter />)

    expect(screen.getByRole('navigation', { name: 'Shopping' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Customer service' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Company' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All products' })).toHaveAttribute(
      'href',
      '/catalogue',
    )
    expect(screen.getByText('VISA')).toBeInTheDocument()
  })

  it('lists the four trust benefits', () => {
    withRouter(<TrustBar />)

    expect(screen.getByText('Quality products')).toBeInTheDocument()
    expect(screen.getByText('Customer support')).toBeInTheDocument()
    expect(screen.getByText('Easy returns')).toBeInTheDocument()
    expect(screen.getByText('Secure payments')).toBeInTheDocument()
  })
})

describe('utilities', () => {
  it('formats currency, numbers and categories', () => {
    expect(formatCurrency(1299)).toBe('$1,299.00')
    expect(formatCurrency(0)).toBe('$0.00')
    expect(formatCurrency('not-a-number')).toBe('—')
    expect(formatNumber(1500)).toBe('1,500')
    expect(formatCategory('home-living')).toBe('Home Living')
    expect(formatCategory('')).toBe('—')
  })

  it('merges class names with later utilities winning', () => {
    const isHidden = false

    expect(cn('p-2', 'p-4')).toBe('p-4')
    expect(cn('text-sm', isHidden && 'hidden', undefined, 'font-bold')).toBe('text-sm font-bold')
  })

  it('reads the API error envelope and falls back safely', () => {
    expect(
      parseApiError({
        response: { data: { error: { code: 'VALIDATION_ERROR', message: 'Bad', field: 'email' } } },
      }),
    ).toEqual({ message: 'Bad', field: 'email', code: 'VALIDATION_ERROR' })

    expect(parseApiError({}, 'Fallback copy')).toEqual({
      message: 'Fallback copy',
      field: null,
      code: null,
    })
  })
})
