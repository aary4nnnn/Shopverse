/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

vi.mock("../../src/services/productApi", () => ({
  fetchProducts: vi.fn(),
  fetchProduct: vi.fn(),
}))

import { fetchProducts } from "../../src/services/productApi"
import { SimilarProducts } from "../../src/components/catalogue/SimilarProducts"

function product(id, overrides = {}) {
  return {
    id,
    name: `Product ${id}`,
    description: "A pantry staple.",
    price: 120,
    category: "grocery",
    imageUrl: "",
    stock: 4,
    isActive: true,
    averageRating: 4,
    ...overrides,
  }
}

function page(data) {
  return { data, page: 1, pageSize: 9, total: data.length }
}

function renderSimilar(props = {}) {
  return render(
    <MemoryRouter>
      <SimilarProducts category="grocery" currentProductId="p1" {...props} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  fetchProducts.mockReset()
})

afterEach(cleanup)

describe("SimilarProducts", () => {
  it("requests the current product category and renders the other listings", async () => {
    fetchProducts.mockResolvedValue(page([product("p1"), product("p2"), product("p3")]))

    renderSimilar()

    expect(await screen.findByText("You May Also Like")).toBeInTheDocument()
    expect(fetchProducts).toHaveBeenCalledWith(
      expect.objectContaining({ category: "grocery", limit: 9 }),
    )

    // The current product is excluded from its own recommendations.
    expect(screen.queryByRole("link", { name: "Product p1" })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Product p2" })).toHaveAttribute(
      "href",
      "/products/p2",
    )
    expect(screen.getByRole("link", { name: "Product p3" })).toBeInTheDocument()
  })

  it("caps the shelf at eight products", async () => {
    const products = Array.from({ length: 9 }, (_, index) => product(`p${index + 1}`))
    fetchProducts.mockResolvedValue(page(products))

    renderSimilar()

    await screen.findByText("You May Also Like")
    const headings = screen.getAllByRole("heading", { level: 3 })
    expect(headings).toHaveLength(8)
  })

  it("shows placeholders while loading", () => {
    fetchProducts.mockReturnValue(new Promise(() => {}))

    const { container } = renderSimilar()

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0)
  })

  it("hides itself when the category has no other products", async () => {
    fetchProducts.mockResolvedValue(page([product("p1")]))

    const { container } = renderSimilar()

    await waitFor(() => expect(fetchProducts).toHaveBeenCalled())
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it("hides itself when the category is missing", () => {
    fetchProducts.mockResolvedValue(page([]))

    const { container } = renderSimilar({ category: "  " })

    expect(container).toBeEmptyDOMElement()
  })

  it("hides itself when the request fails", async () => {
    fetchProducts.mockRejectedValue(new Error("network down"))

    const { container } = renderSimilar()

    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
