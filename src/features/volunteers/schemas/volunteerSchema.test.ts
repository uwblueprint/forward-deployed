import { z } from "zod"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  availabilitySchema,
  availabilitySlotSchema,
  consentSchema,
  dateOfBirthSchema,
  emergencyContactSchema,
  formatDateOfBirthInput,
  parseDateOfBirth,
  personalDetailsSchema,
  RESUME_MAX_BYTES,
  resumeFileSchema,
  resumeSchema,
  skillsSchema,
  stepFourSchema,
  stepOneSchema,
  stepThreeSchema,
  stepTwoSchema,
  volunteerOnboardingSchema,
  volunteerOnboardingStepSchemas,
  volunteerProfileUpdateSchema,
  type Availability,
  type Consent,
  type EmergencyContact,
  type PersonalDetails,
  type Resume,
  type Skills,
} from "./volunteerSchema"

const validPersonalDetails: PersonalDetails = {
  phone: "555-123-4567",
  location: "London, UK",
}

const validAvailability: Availability = {
  availability: [
    { weekday: "monday", shift: "morning" },
    { weekday: "wednesday", shift: "evening" },
  ],
}

const validSkills: Skills = {
  skills: ["First aid", "Event setup"],
}

const validEmergencyContact: EmergencyContact = {
  emergencyContactName: "Grace Hopper",
  emergencyContactPhone: "555-987-6543",
  emergencyContactRelationship: "Sister",
}

const validConsent: Consent = {
  agreedToTerms: true,
}

const validResume: Resume = {
  resumePath: "volunteer-1/resume.pdf",
}

describe("personalDetailsSchema", () => {
  it("accepts valid personal details", () => {
    expect(personalDetailsSchema.safeParse(validPersonalDetails).success).toBe(true)
  })

  it("rejects a malformed phone number with a descriptive message", () => {
    const result = personalDetailsSchema.safeParse({ ...validPersonalDetails, phone: "abc" })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Enter a valid phone number")
  })

  it("rejects a missing location with a descriptive message", () => {
    const result = personalDetailsSchema.safeParse({ ...validPersonalDetails, location: "" })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Location is required")
  })
})

describe("dateOfBirthSchema", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  function dateOfBirth(value: unknown) {
    return dateOfBirthSchema.safeParse({ dateOfBirth: value })
  }

  it("accepts a date typed day first, or the stored YYYY-MM-DD form, and keeps it as typed", () => {
    expect(dateOfBirth("25/12/1990")).toMatchObject({ success: true, data: { dateOfBirth: "25/12/1990" } })
    expect(dateOfBirth(" 2-3-1985 ")).toMatchObject({ success: true, data: { dateOfBirth: "2-3-1985" } })
    expect(dateOfBirth("02031985").success).toBe(true)
    expect(dateOfBirth("1985-03-02").success).toBe(true)
  })

  it("asks for the date when it is empty or missing, with that one message", () => {
    expect(dateOfBirth("").error?.issues.map((issue) => issue.message)).toEqual(["Date of birth is required"])
    expect(dateOfBirth(undefined).error?.issues[0].message).toBe("Date of birth is required")
  })

  it("names the expected format when the date isn't real or can't be read", () => {
    for (const value of ["31/02/1990", "12/25/1990", "next tuesday", "1/1/90"]) {
      expect(dateOfBirth(value).error?.issues[0].message).toBe("Enter a real date as DD/MM/YYYY")
    }
  })

  it("keeps to the database's range: after 1 January 1900 and not in the future", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-09T12:00:00Z"))

    expect(dateOfBirth("01/01/1900").error?.issues[0].message).toBe("Enter a date after 1 January 1900")
    expect(dateOfBirth("02/01/1900").success).toBe(true)
    expect(dateOfBirth("09/12/2026").success).toBe(true)
    expect(dateOfBirth("10/12/2026").error?.issues[0].message).toBe("Date of birth can't be in the future")
  })
})

describe("date of birth helpers", () => {
  it("parseDateOfBirth gives the stored YYYY-MM-DD form, or null for anything that isn't a calendar date", () => {
    expect(parseDateOfBirth("25/12/1990")).toBe("1990-12-25")
    expect(parseDateOfBirth(" 2.3.1985 ")).toBe("1985-03-02")
    expect(parseDateOfBirth("02031985")).toBe("1985-03-02")
    expect(parseDateOfBirth("1985-03-02")).toBe("1985-03-02")
    expect(parseDateOfBirth("29/02/2024")).toBe("2024-02-29")
    expect(parseDateOfBirth("29/02/2023")).toBeNull()
    expect(parseDateOfBirth("00/01/2000")).toBeNull()
  })

  it("formatDateOfBirthInput shows a stored date the way the field takes it", () => {
    expect(formatDateOfBirthInput("1990-12-25")).toBe("25/12/1990")
    expect(formatDateOfBirthInput(null)).toBe("")
    expect(formatDateOfBirthInput("")).toBe("")
  })
})

describe("resumeFileSchema", () => {
  it("accepts the original name and a size up to 5 MB", () => {
    expect(resumeFileSchema.safeParse({ name: "Jane Doe resume.pdf", size: 1 }).success).toBe(true)
    expect(resumeFileSchema.safeParse({ name: "a.pdf", size: RESUME_MAX_BYTES }).success).toBe(true)
  })

  it("refuses a blank or over-long name", () => {
    expect(resumeFileSchema.safeParse({ name: "  ", size: 10 }).error?.issues[0].message).toBe(
      "The resume needs a file name"
    )
    expect(resumeFileSchema.safeParse({ name: `${"a".repeat(252)}.pdf`, size: 10 }).error?.issues[0].message).toBe(
      "Rename the resume to 255 characters or fewer"
    )
  })

  it("refuses an empty file, one over 5 MB, and a size that isn't a whole number", () => {
    expect(resumeFileSchema.safeParse({ name: "a.pdf", size: 0 }).error?.issues[0].message).toBe(
      "The resume file is empty"
    )
    expect(resumeFileSchema.safeParse({ name: "a.pdf", size: RESUME_MAX_BYTES + 1 }).error?.issues[0].message).toBe(
      "Attach a PDF of 5 MB or less"
    )
    expect(resumeFileSchema.safeParse({ name: "a.pdf", size: 1.5 }).success).toBe(false)
    expect(resumeFileSchema.safeParse({ name: "a.pdf", size: "100" }).success).toBe(false)
  })
})

describe("availabilitySlotSchema", () => {
  it("accepts a valid weekday/shift pair", () => {
    expect(availabilitySlotSchema.safeParse({ weekday: "friday", shift: "evening" }).success).toBe(true)
  })

  it("rejects a weekday outside the enum", () => {
    const result = availabilitySlotSchema.safeParse({ weekday: "funday", shift: "evening" })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Pick a valid weekday")
  })

  it("rejects a shift outside the enum", () => {
    const result = availabilitySlotSchema.safeParse({ weekday: "friday", shift: "midnight" })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Pick a shift preference")
  })
})

describe("availabilitySchema", () => {
  it("accepts a valid grid selection", () => {
    expect(availabilitySchema.safeParse(validAvailability).success).toBe(true)
  })

  it("accepts independent (weekday, shift) combinations, not just whole days", () => {
    const result = availabilitySchema.safeParse({
      availability: [
        { weekday: "saturday", shift: "morning" },
        { weekday: "tuesday", shift: "evening" },
      ],
    })
    expect(result.success).toBe(true)
  })

  it("rejects an empty selection with a descriptive message", () => {
    const result = availabilitySchema.safeParse({ availability: [] })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Select at least one time you're available")
  })
})

describe("skillsSchema", () => {
  it("accepts a non-empty skills list", () => {
    expect(skillsSchema.safeParse(validSkills).success).toBe(true)
  })

  it("rejects an empty skills list with a descriptive message", () => {
    const result = skillsSchema.safeParse({ skills: [] })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Select or enter at least one skill")
  })
})

describe("emergencyContactSchema", () => {
  it("accepts a valid emergency contact", () => {
    expect(emergencyContactSchema.safeParse(validEmergencyContact).success).toBe(true)
  })

  it("rejects a missing emergency contact name with a descriptive message", () => {
    const result = emergencyContactSchema.safeParse({
      ...validEmergencyContact,
      emergencyContactName: "",
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Emergency contact name is required")
  })

  it("rejects a malformed emergency contact phone with a descriptive message", () => {
    const result = emergencyContactSchema.safeParse({
      ...validEmergencyContact,
      emergencyContactPhone: "abc",
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Enter a valid phone number")
  })

  it("rejects a missing relationship with a descriptive message", () => {
    const result = emergencyContactSchema.safeParse({
      ...validEmergencyContact,
      emergencyContactRelationship: "",
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Relationship to emergency contact is required")
  })
})

describe("consentSchema", () => {
  it("accepts agreedToTerms: true", () => {
    expect(consentSchema.safeParse(validConsent).success).toBe(true)
  })

  it("rejects agreedToTerms: false with a descriptive message", () => {
    const result = consentSchema.safeParse({ agreedToTerms: false })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("You must accept the terms to continue")
  })

  it("rejects a missing agreedToTerms field", () => {
    expect(consentSchema.safeParse({}).success).toBe(false)
  })
})

describe("resumeSchema", () => {
  it("accepts a non-empty resume path", () => {
    expect(resumeSchema.safeParse(validResume).success).toBe(true)
  })

  it("rejects an empty resume path with a descriptive message", () => {
    const result = resumeSchema.safeParse({ resumePath: "" })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Attach your resume as a PDF")
  })
})

describe("composed onboarding step schemas", () => {
  it("stepOneSchema accepts valid personal details with a date of birth and rejects invalid ones", () => {
    expect(stepOneSchema.safeParse({ ...validPersonalDetails, dateOfBirth: "25/12/1990" }).success).toBe(true)
    expect(stepOneSchema.safeParse({ ...validPersonalDetails, dateOfBirth: "25/12/1990", location: "" }).success).toBe(
      false
    )
    expect(stepOneSchema.safeParse(validPersonalDetails).success).toBe(false)
  })

  it("stepTwoSchema accepts a valid availability grid and rejects an empty one", () => {
    expect(stepTwoSchema.safeParse(validAvailability).success).toBe(true)
    expect(stepTwoSchema.safeParse({ availability: [] }).success).toBe(false)
  })

  it("stepThreeSchema is just the resume - skills/emergency contact aren't collected here", () => {
    expect(stepThreeSchema.safeParse(validResume).success).toBe(true)
    expect(stepThreeSchema.safeParse({ resumePath: "" }).success).toBe(false)
  })

  it("stepFourSchema is the confirm-your-answers consent", () => {
    expect(stepFourSchema.safeParse(validConsent).success).toBe(true)
    expect(stepFourSchema.safeParse({ agreedToTerms: false }).success).toBe(false)
  })

  it("exposes the step schemas in order for direct use with useMultiStepWizard", () => {
    expect(volunteerOnboardingStepSchemas).toHaveLength(4)
    expect(volunteerOnboardingStepSchemas[0]).toBe(stepOneSchema)
    expect(volunteerOnboardingStepSchemas[1]).toBe(stepTwoSchema)
    expect(volunteerOnboardingStepSchemas[2]).toBe(stepThreeSchema)
    expect(volunteerOnboardingStepSchemas[3]).toBe(stepFourSchema)
  })
})

describe("volunteerOnboardingSchema (full combined payload)", () => {
  const validPayload = {
    ...validPersonalDetails,
    dateOfBirth: "25/12/1990",
    ...validAvailability,
    ...validResume,
    ...validConsent,
  }

  it("accepts a fully valid combined payload", () => {
    expect(volunteerOnboardingSchema.safeParse(validPayload).success).toBe(true)
  })

  it("rejects when any field from any step is invalid", () => {
    expect(volunteerOnboardingSchema.safeParse({ ...validPayload, location: "" }).success).toBe(false)
    expect(volunteerOnboardingSchema.safeParse({ ...validPayload, dateOfBirth: "" }).success).toBe(false)
    expect(volunteerOnboardingSchema.safeParse({ ...validPayload, availability: [] }).success).toBe(false)
    expect(volunteerOnboardingSchema.safeParse({ ...validPayload, resumePath: "" }).success).toBe(false)
    expect(volunteerOnboardingSchema.safeParse({ ...validPayload, agreedToTerms: false }).success).toBe(false)
  })
})

describe("volunteerProfileUpdateSchema", () => {
  it("still composes personal details, availability, skills, and emergency contact - unaffected by onboarding's step changes", () => {
    const validProfile = {
      ...validPersonalDetails,
      ...validAvailability,
      ...validSkills,
      ...validEmergencyContact,
    }
    expect(volunteerProfileUpdateSchema.safeParse(validProfile).success).toBe(true)
  })

  it("rejects when any merged group is invalid", () => {
    const validProfile = {
      ...validPersonalDetails,
      ...validAvailability,
      ...validSkills,
      ...validEmergencyContact,
    }
    expect(volunteerProfileUpdateSchema.safeParse({ ...validProfile, phone: "abc" }).success).toBe(false)
    expect(volunteerProfileUpdateSchema.safeParse({ ...validProfile, availability: [] }).success).toBe(false)
  })

  // Onboarding no longer collects either, so staff must still be able to save such a profile.
  it("accepts no skills and a wholly blank emergency contact", () => {
    const result = volunteerProfileUpdateSchema.safeParse({
      ...validPersonalDetails,
      ...validAvailability,
      skills: [],
      emergencyContactName: " ",
      emergencyContactPhone: "",
      emergencyContactRelationship: "",
    })
    expect(result.success).toBe(true)
  })

  it("asks for the rest of an emergency contact that was started", () => {
    const result = volunteerProfileUpdateSchema.safeParse({
      ...validPersonalDetails,
      ...validAvailability,
      ...validSkills,
      emergencyContactName: "Grace Hopper",
      emergencyContactPhone: "",
      emergencyContactRelationship: "",
    })
    expect(result.success).toBe(false)
    const fieldErrors = result.success ? {} : z.flattenError(result.error).fieldErrors
    expect(fieldErrors).toEqual({
      emergencyContactPhone: ["Enter a valid phone number"],
      emergencyContactRelationship: ["Relationship to emergency contact is required"],
    })
  })
})

describe("independent regroupability", () => {
  it("allows composing a unit into a brand new grouping without touching the originals", () => {
    // Proves the field groups aren't hard-wired to any one step split - any
    // other combination still works on its own.
    const adHocGroup = personalDetailsSchema.merge(consentSchema)

    expect(adHocGroup.safeParse({ ...validPersonalDetails, ...validConsent }).success).toBe(true)
    expect(adHocGroup.safeParse({ ...validPersonalDetails, agreedToTerms: false }).success).toBe(false)

    // The originals are unaffected by having been composed elsewhere.
    expect(personalDetailsSchema.safeParse(validPersonalDetails).success).toBe(true)
    expect(consentSchema.safeParse(validConsent).success).toBe(true)
  })
})
