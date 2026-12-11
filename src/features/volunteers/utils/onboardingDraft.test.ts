import { describe, expect, it } from "vitest"

import { splitOnboardingDraft } from "./onboardingDraft"

describe("splitOnboardingDraft", () => {
  it("separates the answers from the resume path, name and size", () => {
    expect(
      splitOnboardingDraft({ q1: "Hello", __resumePath: "v/abc.pdf", __resumeName: "myresume.pdf", __resumeSize: 2516582 })
    ).toEqual({
      responses: { q1: "Hello" },
      resumePath: "v/abc.pdf",
      resumeFile: { name: "myresume.pdf", size: 2516582 },
      waiver: null,
    })
  })

  it("keeps the attached signed waiver apart from the answers", () => {
    expect(
      splitOnboardingDraft({
        q1: "Hello",
        __resumePath: "v/abc.pdf",
        __waiverPath: "v/def.jpg",
        __waiverName: "signed.jpg",
        __waiverSize: 2048,
      })
    ).toMatchObject({
      responses: { q1: "Hello" },
      waiver: { path: "v/def.jpg", name: "signed.jpg", size: 2048 },
    })
  })

  it("drops a waiver whose details are incomplete", () => {
    expect(splitOnboardingDraft({ __waiverPath: "v/def.pdf", __waiverSize: 2048 }).waiver).toBeNull()
  })

  it("has no file details for a draft saved before they were kept", () => {
    expect(splitOnboardingDraft({ __resumePath: "v/abc.pdf" })).toEqual({
      responses: {},
      resumePath: "v/abc.pdf",
      resumeFile: null,
      waiver: null,
    })
  })

  it("drops file details that have no resume to belong to", () => {
    expect(splitOnboardingDraft({ __resumePath: "", __resumeName: "old.pdf", __resumeSize: 10 })).toEqual({
      responses: {},
      resumePath: null,
      resumeFile: null,
      waiver: null,
    })
  })
})
