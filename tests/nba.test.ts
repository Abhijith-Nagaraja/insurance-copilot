import { describe, it, expect } from "vitest";
import { selectNextBestAction } from "@/lib/nba/selector";
import type { ClaimIntake } from "@/lib/types";

const SF = { lat: 37.77, lng: -122.42 }; // synthetic "where the claim is"

function intake(overrides: Partial<ClaimIntake>): ClaimIntake {
  return {
    caller_name: "Test",
    location_freetext: "somewhere",
    situation_summary: "test",
    situation_category: "battery",
    severity: "minor",
    vehicle_drivable: false,
    injuries_reported: false,
    notes: "",
    dialog_complete: true,
    ...overrides,
  };
}

describe("selectNextBestAction", () => {
  it("dispatches mobile repair for a drivable battery issue with a nearby mobile mechanic", () => {
    const result = selectNextBestAction({
      intake: intake({ situation_category: "battery", vehicle_drivable: false }),
      claimLocation: SF,
      mobileRepairAllowed: true,
    });
    expect(result.action).toBe("dispatch_mobile_repair");
    expect(result.garage?.services).toContain("battery");
  });

  it("dispatches a tow when mobile repair is not allowed by the policy", () => {
    const result = selectNextBestAction({
      intake: intake({ situation_category: "battery" }),
      claimLocation: SF,
      mobileRepairAllowed: false,
    });
    expect(result.action).toBe("dispatch_tow");
    expect(result.garage?.services).toContain("tow");
  });

  it("falls back to partner_referral when no garage matches the required service", () => {
    const result = selectNextBestAction({
      intake: intake({ situation_category: "collision" }),
      claimLocation: { lat: -33.86, lng: 151.20 }, // Sydney, far from all SF garages
      mobileRepairAllowed: true,
      maxTowMiles: 10,
    });
    expect(result.action).toBe("partner_referral");
  });

  it("estimates ETA in 15-minute increments based on distance", () => {
    const result = selectNextBestAction({
      intake: intake({ situation_category: "battery" }),
      claimLocation: SF,
      mobileRepairAllowed: true,
    });
    expect(result.estimated_eta_minutes).toBeGreaterThan(0);
    expect(result.estimated_eta_minutes! % 5).toBe(0);
  });
});
