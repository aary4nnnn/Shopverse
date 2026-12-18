/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import Reviews from "../../src/components/reviews/Reviews"

let urlCounter = 0

beforeEach(() => {
  urlCounter = 0
  URL.createObjectURL = vi.fn(() => `blob:mock-${++urlCounter}`)
  URL.revokeObjectURL = vi.fn()
})

afterEach(cleanup)

const image = (name = "photo.png") => new File(["img"], name, { type: "image/png" })
const video = (name = "clip.mp4") => new File(["vid"], name, { type: "video/mp4" })

function fileInput(container) {
  return container.querySelector('input[type="file"]')
}

describe("Reviews", () => {
  it("shows empty state with zero summary", () => {
    render(<Reviews />)
    expect(screen.getByText("No reviews yet.")).toBeInTheDocument()
    expect(screen.getByText("0.0 (0 reviews)")).toBeInTheDocument()
  })

  it("configures the file input for multiple images and videos", () => {
    const { container } = render(<Reviews />)
    const input = fileInput(container)
    expect(input).toHaveAttribute("accept", "image/*,video/*")
    expect(input).toHaveAttribute("multiple")
  })

  it("rejects an empty review", async () => {
    const user = userEvent.setup()
    render(<Reviews />)
    await user.click(screen.getByRole("button", { name: "Submit review" }))
    expect(screen.getByRole("alert")).toHaveTextContent(/write your review/i)
    expect(screen.getByText("No reviews yet.")).toBeInTheDocument()
  })

  it("rejects a whitespace-only review", async () => {
    const user = userEvent.setup()
    render(<Reviews />)
    await user.type(screen.getByLabelText("Your review"), "   ")
    await user.click(screen.getByRole("button", { name: "Submit review" }))
    expect(screen.getByRole("alert")).toBeInTheDocument()
  })

  it("adds a review, updates count and average, and clears the form", async () => {
    const user = userEvent.setup()
    render(<Reviews />)

    await user.type(screen.getByLabelText("Your review"), "Great product")
    await user.selectOptions(screen.getByLabelText("Rating"), "4")
    await user.click(screen.getByRole("button", { name: "Submit review" }))

    expect(screen.getByText("Great product")).toBeInTheDocument()
    expect(screen.getByText("4.0 (1 review)")).toBeInTheDocument()
    expect(screen.queryByText("No reviews yet.")).not.toBeInTheDocument()
    expect(screen.getByLabelText("Your review")).toHaveValue("")
    expect(screen.getByLabelText("Rating")).toHaveValue("5")
  })

  it("averages multiple reviews and lists the newest first", async () => {
    const user = userEvent.setup()
    render(<Reviews />)

    await user.type(screen.getByLabelText("Your review"), "First")
    await user.selectOptions(screen.getByLabelText("Rating"), "5")
    await user.click(screen.getByRole("button", { name: "Submit review" }))

    await user.type(screen.getByLabelText("Your review"), "Second")
    await user.selectOptions(screen.getByLabelText("Rating"), "2")
    await user.click(screen.getByRole("button", { name: "Submit review" }))

    expect(screen.getByText("3.5 (2 reviews)")).toBeInTheDocument()
    const items = screen.getAllByRole("listitem")
    expect(items[0]).toHaveTextContent("Second")
    expect(items[1]).toHaveTextContent("First")
  })

  it("previews selected image and video files", async () => {
    const user = userEvent.setup()
    const { container } = render(<Reviews />)

    await user.upload(fileInput(container), [image("a.png"), video("b.mp4")])

    expect(screen.getByAltText("a.png")).toHaveAttribute("src", "blob:mock-1")
    expect(container.querySelector("form video")).toHaveAttribute("src", "blob:mock-2")
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2)
  })

  it("removes a previewed file", async () => {
    const user = userEvent.setup()
    const { container } = render(<Reviews />)

    await user.upload(fileInput(container), [image("a.png"), image("b.png")])
    await user.click(screen.getByRole("button", { name: "Remove a.png" }))

    expect(screen.queryByAltText("a.png")).not.toBeInTheDocument()
    expect(screen.getByAltText("b.png")).toBeInTheDocument()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-1")
  })

  it("renders submitted media in the review and clears previews", async () => {
    const user = userEvent.setup()
    const { container } = render(<Reviews />)

    await user.type(screen.getByLabelText("Your review"), "With media")
    await user.upload(fileInput(container), [image("a.png"), video("b.mp4")])
    await user.click(screen.getByRole("button", { name: "Submit review" }))

    const form = container.querySelector("form")
    expect(within(form).queryByAltText("a.png")).not.toBeInTheDocument()
    expect(form.querySelector("video")).toBeNull()

    const review = screen.getByRole("listitem")
    expect(within(review).getByAltText("a.png")).toHaveClass("h-32", "w-32", "object-cover", "rounded-lg")
    const reviewVideo = review.querySelector("video")
    expect(reviewVideo).toHaveAttribute("controls")
    expect(reviewVideo).toHaveAttribute("src", "blob:mock-2")
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  })
})
