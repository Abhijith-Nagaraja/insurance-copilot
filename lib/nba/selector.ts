import { listGarages, distanceKm } from "@/lib/data/garages";
import type { ClaimIntake, Garage, NextBestAction } from "@/lib/types";

const KM_PER_MILE = 1.60934;

const SERVICE_FOR_CATEGORY: Record<ClaimIntake["situation_category"], Garage["services"][number]> = {
  battery: "battery",
  tire: "tire",
  lockout: "mobile_repair",
  mechanical: "mobile_repair",
  collision: "bodywork",
  weather: "tow",
  off_road: "tow",
  other: "tow",
};

export function selectNextBestAction(args: {
  intake: ClaimIntake;
  claimLocation: { lat: number; lng: number };
  mobileRepairAllowed: boolean;
  maxTowMiles?: number;
}): NextBestAction {
  const requiredService = SERVICE_FOR_CATEGORY[args.intake.situation_category];
  const garages = listGarages();

  // Prefer mobile repair when policy allows and the situation is amenable.
  const preferMobile =
    args.mobileRepairAllowed &&
    args.intake.vehicle_drivable === false &&
    ["battery", "tire", "lockout", "mechanical"].includes(args.intake.situation_category);

  const action: NextBestAction["action"] = preferMobile ? "dispatch_mobile_repair" : "dispatch_tow";
  const serviceNeeded: Garage["services"][number] = preferMobile
    ? "mobile_repair"
    : action === "dispatch_tow"
    ? "tow"
    : requiredService;

  const candidates = garages
    .filter((g) => g.services.includes(serviceNeeded))
    .filter((g) => g.approved_by_insurer)
    .map((g) => ({ g, distanceKm: distanceKm(args.claimLocation, g) }))
    .filter((c) => {
      if (action !== "dispatch_tow") return true;
      if (args.maxTowMiles === undefined) return true;
      return c.distanceKm <= args.maxTowMiles * KM_PER_MILE;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  if (candidates.length === 0) {
    return {
      action: "partner_referral",
      rationale: `No approved garage offering "${serviceNeeded}" within range; refer to partner roadside network.`,
    };
  }

  const { g: garage, distanceKm: dist } = candidates[0];
  // Crude ETA: 25 km/h average + 10 min dispatch overhead, rounded to nearest 5 min.
  const rawEta = 10 + (dist / 25) * 60;
  const eta = Math.max(5, Math.round(rawEta / 5) * 5);

  return {
    action,
    garage,
    estimated_eta_minutes: eta,
    rationale: `Closest approved garage with "${serviceNeeded}" service is ${garage.name} at ${dist.toFixed(1)} km.`,
  };
}
