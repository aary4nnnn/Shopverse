/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../src/services/productApi', () => ({
  fetchProducts: vi.fn(),
  fetchProduct: vi.fn(),
}))

import { fetchProducts } from '../../src/services/productApi'
import { AuthContext } from '../../src/context/AuthContext'
import { HomePage } from '../../src/pages/HomePage'
import { NewArrivals } from '../../src/components/home/NewArrivals'
import { CategoryCircles } from '../../src/components/home/CategoryCircles'
import { Newsletter } from '../../src/components/home/Newsletter'

const ARRIVALS = [
  {
    id: 'p1',
    name: 'Pro Match Football',
    price: 44,
    category: 'sports',
    imageUrl: 'https://cdn.example.com/football.png',
    stock: 85,
    averageRating: 4.8,
  },
  {
    id: 'p2',
    name: 'Retro Court Sneakers',
    price: 109,
    category: 'footwear',
    imageUrl: '',
    stock: 46,
    averageRating: 4.2,
  },
  {
    id: 'p3',
    name: 'Mechanical Keyboard',
    price: 119,
    category: 'electronics',
    imageUrl: '',
    stock: 5,
    averageRating: 4.1,
  },
  {
    id: 'p4',
    name: 'Raw Wildflower Honey',
    price: 18,
    category: 'grocery',
    imageUrl: '',
    stock: 0,
    averageRating: 4.5,
  },
  {
    id: 'p5',
    name: 'Brass Arc Floor Lamp',
    price: 189,
    category: 'home-living',
    imageUrl: '',
    stock: 21,
    averageRating: 4.0,
  },
]

/** Routes each homepage query to the slice it asks for. */
function catalogueResponder({ arrivals = ARRIVALS, counts = 7 } = {}) {
  return vi.fn(async (params = {}) => {
    if (params.category) return { data: [], page: 1, pageSize: 1, total: counts }
    if (params.limit === 1) return { data: arrivals.slice(0, 1), page: 1, pageSize: 1, total: 1 }
    return { data: arrivals, page: 1, pageSize: 5, total: arrivals.length }
  })
}

function renderHome(user = null) {
  return render(
    <AuthContext.Provider value={{ user, isLoading: false }}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('HomePage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    fetchProducts.mockImplementation(catalogueResponder())
  })

  it('renders the hero headline with a shop-now call to action', async () => {
    renderHome()

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      /Live beautifully/i,
    )
    expect(screen.getByRole('link', { name: 'Shop now' })).toHaveAttribute('href', '/catalogue')
    expect(screen.getByRole('link', { name: 'New arrivals' })).toHaveAttribute(
      'href',
      '/catalogue?sort=newest',
    )
  })

  it('shows a promotional product card built from a real top-rated product', async () => {
    renderHome()

    expect(await screen.findByRole('link', { name: 'Shop this' })).toHaveAttribute(
      'href',
      '/products/p1',
    )
    await waitFor(() =>
      expect(fetchProducts).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 1, sort: 'rating' }),
      ),
    )
  })

  it('renders the seasonal sale banner with a deals link', async () => {
    renderHome()

    expect(await screen.findByText('Seasonal sale is live')).toBeInTheDocument()
    expect(screen.getByText('40%')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Explore deals' })).toHaveAttribute(
      'href',
      '/catalogue?sort=price_asc',
    )
  })

  it('renders the newsletter and trust sections', async () => {
    renderHome()

    expect(await screen.findByRole('button', { name: 'Subscribe' })).toBeInTheDocument()
    expect(screen.getByText('Quality products')).toBeInTheDocument()
    expect(screen.getByText('Secure payments')).toBeInTheDocument()
  })

  it('invites signed-out visitors to register but hides that block once signed in', async () => {
    renderHome()
    expect(
      await screen.findByRole('link', { name: 'Create your account' }),
    ).toBeInTheDocument()

    cleanup()
    renderHome({ id: 'c1', role: 'customer' })
    await screen.findByText('Seasonal sale is live')
    expect(screen.queryByRole('link', { name: 'Create your account' })).not.toBeInTheDocument()
  })
})

describe('CategoryCircles', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    fetchProducts.mockImplementation(catalogueResponder({ counts: 12 }))
  })

  it('renders every department with a live product count and a filtered link', async () => {
    render(
      <MemoryRouter>
        <CategoryCircles />
      </MemoryRouter>,
    )

    const sports = await screen.findByRole('link', { name: /Sports/ })
    expect(sports).toHaveAttribute('href', '/catalogue?category=sports')

    expect(await screen.findAllByText('12 items')).toHaveLength(8)
    expect(screen.getByRole('link', { name: /Home & Living/ })).toHaveAttribute(
      'href',
      '/catalogue?category=home-living',
    )
  })

  it('degrades to a Browse label when a count request fails', async () => {
    fetchProducts.mockRejectedValue(new Error('offline'))

    render(
      <MemoryRouter>
        <CategoryCircles />
      </MemoryRouter>,
    )

    expect(await screen.findAllByText('Browse')).toHaveLength(8)
  })
})

describe('NewArrivals', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    fetchProducts.mockImplementation(catalogueResponder())
  })

  it('renders five live products with prices, ratings and detail links', async () => {
    render(
      <MemoryRouter>
        <NewArrivals />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Pro Match Football')).toBeInTheDocument()
    expect(screen.getByText('$44.00')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Retro Court Sneakers' })).toHaveAttribute(
      'href',
      '/products/p2',
    )
    expect(screen.getAllByLabelText('Rated 5 out of 5').length).toBeGreaterThan(0)
  })

  it('derives badges from real stock and rating data', async () => {
    render(
      <MemoryRouter>
        <NewArrivals />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Top rated')).toBeInTheDocument()
    expect(screen.getByText('Only 5 left')).toBeInTheDocument()
    expect(screen.getByText('Sold out')).toBeInTheDocument()
  })

  it('renders nothing when the catalogue is empty', async () => {
    fetchProducts.mockImplementation(catalogueResponder({ arrivals: [] }))

    const { container } = render(
      <MemoryRouter>
        <NewArrivals />
      </MemoryRouter>,
    )

    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('renders nothing when the request fails', async () => {
    fetchProducts.mockRejectedValue(new Error('offline'))

    const { container } = render(
      <MemoryRouter>
        <NewArrivals />
      </MemoryRouter>,
    )

    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})

describe('Wishlist', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    fetchProducts.mockImplementation(catalogueResponder())
  })

  it('adds a product to the wishlist and persists it', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <NewArrivals />
      </MemoryRouter>,
    )

    const save = await screen.findByRole('button', { name: 'Save Pro Match Football' })
    expect(save).toHaveAttribute('aria-pressed', 'false')

    await user.click(save)

    const saved = await screen.findByRole('button', {
      name: 'Remove Pro Match Football from wishlist',
    })
    expect(saved).toHaveAttribute('aria-pressed', 'true')
    expect(JSON.parse(window.localStorage.getItem('shopverse.wishlist'))).toEqual(['p1'])
  })

  it('removes a product from the wishlist', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem('shopverse.wishlist', JSON.stringify(['p1', 'p2']))

    render(
      <MemoryRouter>
        <NewArrivals />
      </MemoryRouter>,
    )

    await user.click(
      await screen.findByRole('button', { name: 'Remove Pro Match Football from wishlist' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Save Pro Match Football' }),
    ).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem('shopverse.wishlist'))).toEqual(['p2'])
  })

  it('shows previously wishlisted products as saved on load', async () => {
    window.localStorage.setItem('shopverse.wishlist', JSON.stringify(['p3']))

    render(
      <MemoryRouter>
        <NewArrivals />
      </MemoryRouter>,
    )

    expect(
      await screen.findByRole('button', { name: 'Remove Mechanical Keyboard from wishlist' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save Pro Match Football' })).toBeInTheDocument()
  })

  it('survives a corrupted wishlist entry in storage', async () => {
    window.localStorage.setItem('shopverse.wishlist', '{not json')

    render(
      <MemoryRouter>
        <NewArrivals />
      </MemoryRouter>,
    )

    expect(
      await screen.findByRole('button', { name: 'Save Pro Match Football' }),
    ).toBeInTheDocument()
  })
})

describe('Newsletter', () => {
  afterEach(cleanup)

  it('confirms the subscription only after a valid email is submitted', async () => {
    const user = userEvent.setup()

    render(<Newsletter />)

    const confirmation = screen.getByRole('status')
    expect(confirmation).toHaveClass('opacity-0')

    await user.type(screen.getByLabelText('Email address'), 'ada@example.com')
    await user.click(screen.getByRole('button', { name: 'Subscribe' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveClass('opacity-100'))
    expect(screen.getByLabelText('Email address')).toHaveValue('')
  })

  it('does not submit an empty email', async () => {
    const user = userEvent.setup()

    render(<Newsletter />)
    await user.click(screen.getByRole('button', { name: 'Subscribe' }))

    expect(screen.getByRole('status')).toHaveClass('opacity-0')
  })
})

describe('homepage composition', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    fetchProducts.mockImplementation(catalogueResponder())
  })

  it('places the new-arrivals grid inside its own labelled section', async () => {
    renderHome()

    const heading = await screen.findByRole('heading', { name: 'New arrivals' })
    const section = heading.closest('section')
    expect(within(section).getByText('Pro Match Football')).toBeInTheDocument()
  })
})
