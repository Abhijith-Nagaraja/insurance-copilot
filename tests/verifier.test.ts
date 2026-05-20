import { describe, it, expect } from "vitest";
import { verifyCitations } from "@/lib/llm/verifier";

const POLICY = `# Policy
- **Off-road incidents:** any breakdown or damage occurring while the vehicle was being operated on unpaved roads, fire roads, trails, beaches, or other surfaces not designated for ordinary passenger vehicle use is excluded from coverage.
- **Commercial use:** any incident occurring while the vehicle was being used for hire, delivery, ride-share, or any commercial purpose is excluded.`;

describe("verifyCitations", () => {
  it("passes when every citation is a verbatim substring of the policy", () => {
    const result = verifyCitations(POLICY, [
      "any breakdown or damage occurring while the vehicle was being operated on unpaved roads",
      "used for hire, delivery, ride-share, or any commercial purpose",
    ]);
    expect(result.ok).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it("fails when a citation is hallucinated", () => {
    const result = verifyCitations(POLICY, [
      "any breakdown or damage occurring while the vehicle was being operated on unpaved roads",
      "incidents involving alien abduction are not covered",
    ]);
    expect(result.ok).toBe(false);
    expect(result.missing).toHaveLength(1);
    expect(result.missing[0]).toContain("alien");
  });

  it("normalizes whitespace and is case-insensitive when matching", () => {
    const result = verifyCitations(POLICY, ["OFF-ROAD   incidents:  any breakdown"]);
    expect(result.ok).toBe(true);
  });

  it("treats empty citations list as a verification failure (must cite something)", () => {
    const result = verifyCitations(POLICY, []);
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/no citations/i);
  });
});
