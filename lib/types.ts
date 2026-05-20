export type Vehicle = {
  make: string;
  model: string;
  year: number;
  plate: string;
};

export type Customer = {
  id: string;
  name: string;
  policyId: string;
  phone: string;
  email: string;
  vehicle: Vehicle;
};

export type Garage = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  services: ("tow" | "mobile_repair" | "battery" | "tire" | "bodywork")[];
  hours: "24x7" | "9-6";
  approved_by_insurer: boolean;
};

export type Policy = {
  id: string;
  tier: "Basic" | "Standard" | "Premium";
  text: string; // full markdown content
};

/** Structured output of the intake conversation. */
export type ClaimIntake = {
  caller_name: string;
  location_freetext: string;
  situation_summary: string;
  situation_category:
    | "battery"
    | "tire"
    | "lockout"
    | "mechanical"
    | "collision"
    | "weather"
    | "off_road"
    | "other";
  severity: "minor" | "moderate" | "severe";
  vehicle_drivable: boolean;
  injuries_reported: boolean;
  notes: string;
  dialog_complete: boolean;
};

/** Structured output of the coverage check. */
export type CoverageDecision = {
  covered: boolean;
  reason: string;
  policy_clauses_cited: string[];
  confidence: "low" | "medium" | "high";
  requires_human_review: boolean;
};

/** Next-best-action result. */
export type NextBestAction = {
  action: "dispatch_mobile_repair" | "dispatch_tow" | "no_action" | "partner_referral";
  garage?: Garage;
  estimated_eta_minutes?: number;
  rationale: string;
};

/** A turn in the intake conversation. */
export type DialogTurn = {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
};

/** End-to-end session state. */
export type Session = {
  id: string;
  customerId: string;
  status:
    | "intake"
    | "deciding"
    | "human_review"
    | "approved"
    | "denied"
    | "completed";
  dialog: DialogTurn[];
  intake?: ClaimIntake;
  decision?: CoverageDecision;
  supervisorOverride?: { covered: boolean; note: string; supervisor: string };
  nba?: NextBestAction;
  notification?: { title: string; body: string; contactEmail: string };
  createdAt: number;
  updatedAt: number;
};
