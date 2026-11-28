import { describe, expect, it } from "vitest";
import { CERTIFICATE_CODE_PATTERN, newCertificateCode } from "@/lib/tokens";
import { slugify } from "@/lib/validation";
import { bucketByWeek } from "@/lib/analytics";

describe("certificate codes", () => {
  it("are well-formed and unique", () => {
    const codes = new Set(Array.from({ length: 2000 }, () => newCertificateCode()));
    expect(codes.size).toBe(2000);
    for (const c of codes) expect(c).toMatch(CERTIFICATE_CODE_PATTERN);
  });
});

describe("slugify", () => {
  it("makes readable URL slugs", () => {
    expect(slugify("Intro to SQL: Joins & Indexes!")).toBe("intro-to-sql-joins-indexes");
    expect(slugify("Café déjà vu")).toBe("cafe-deja-vu");
    expect(slugify("!!!")).toBe("course");
  });
});

describe("weekly buckets", () => {
  it("counts by ISO week (Monday start, UTC)", () => {
    const now = new Date("2026-11-25T12:00:00Z"); // a Wednesday
    const points = bucketByWeek([new Date("2026-11-23T00:00:00Z"), new Date("2026-11-22T23:59:00Z"), new Date("2025-01-01")], [new Date("2026-11-24")], 2, now);
    expect(points.map((p) => p.week)).toEqual(["2026-11-16", "2026-11-23"]);
    expect(points.map((p) => p.enrollments)).toEqual([1, 1]);
    expect(points[1].completions).toBe(1);
  });
});
