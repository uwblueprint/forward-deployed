import { describe, expect, it } from "vitest"

import {
  availabilitySchema,
  availabilitySlotSchema,
  consentSchema,
  emergencyContactSchema,
  personalDetailsSchema,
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
  it("stepOneSchema accepts valid personal details and rejects invalid ones", () => {
    expect(stepOneSchema.safeParse(validPersonalDetails).success).toBe(true)
    expect(stepOneSchema.safeParse({ ...validPersonalDetails, location: "" }).success).toBe(false)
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
    ...validAvailability,
    ...validResume,
    ...validConsent,
  }

  it("accepts a fully valid combined payload", () => {
    expect(volunteerOnboardingSchema.safeParse(validPayload).success).toBe(true)
  })

  it("rejects when any field from any step is invalid", () => {
    expect(volunteerOnboardingSchema.safeParse({ ...validPayload, location: "" }).success).toBe(false)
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
    expect(volunteerProfileUpdateSchema.safeParse({ ...validProfile, skills: [] }).success).toBe(false)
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
