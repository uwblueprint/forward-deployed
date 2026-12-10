import { describe, expect, it } from "vitest"

import { hasReviewQueue, reviewFailureMessage, reviewFailureText, reviewQueueLabel } from "./reviewQueue"

describe("reviewQueueLabel", () => {
  it("is Pending review when the event requires approval, else Waitlist", () => {
    expect(reviewQueueLabel({ requires_approval: true })).toBe("Pending review")
    expect(reviewQueueLabel({ requires_approval: false })).toBe("Waitlist")
  })
})

describe("hasReviewQueue", () => {
  it("shows while approval or the waitlist is on, or anyone is still waiting", () => {
    expect(hasReviewQueue({ requires_approval: true, waitlist_enabled: false }, 0)).toBe(true)
    expect(hasReviewQueue({ requires_approval: false, waitlist_enabled: true }, 0)).toBe(true)
    expect(hasReviewQueue({ requires_approval: false, waitlist_enabled: false }, 2)).toBe(true)
    expect(hasReviewQueue({ requires_approval: false, waitlist_enabled: false }, 0)).toBe(false)
  })
})

describe("reviewFailureMessage", () => {
  it("names everyone left waiting, with the reason for each", () => {
    expect(
      reviewFailureMessage("accept", 5, [
        { name: "Alex Johnson", reason: "full" },
        { name: "Sam Lee", reason: "role-full", roleName: "Setup" },
      ])
    ).toBe("Couldn't accept 2 of 5: Alex Johnson (the event is full); Sam Lee (the Setup role is full).")
  })

  it("reads as one sentence for a single sign-up", () => {
    expect(reviewFailureMessage("reject", 1, [{ name: "Alex Johnson", reason: "not-pending" }])).toBe(
      "Couldn't reject Alex Johnson: someone already reviewed it, or they cancelled."
    )
  })

  it("explains every reason", () => {
    expect(reviewFailureText({ reason: "role-full" })).toBe("their role is full")
    expect(reviewFailureText({ reason: "not-found" })).toBe("the sign-up no longer exists")
    expect(reviewFailureText({ reason: "failed" })).toBe("something went wrong")
  })
})
