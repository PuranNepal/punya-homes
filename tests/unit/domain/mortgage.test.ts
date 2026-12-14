import { describe, expect, test } from "vitest";
import {
  calculateMortgage,
  MORTGAGE_DEFAULTS,
  mortgageInputSchema,
  parseMoneyInput,
  type MortgageInput,
} from "@/domain/mortgage";

const base = (over: Partial<MortgageInput> = {}): MortgageInput => ({
  price: 375_000,
  down: { mode: "amount", value: 75_000 }, // loan 300,000
  ratePercent: 6,
  termYears: 30,
  propertyTax: { mode: "amount", value: 0 },
  insuranceAnnual: 0,
  hoaMonthly: 0,
  mortgageInsurance: { mode: "amount", value: 0 },
  ...over,
});

describe("calculateMortgage", () => {
  test("standard amortization: 300,000 at 6%", () => {
    expect(calculateMortgage(base()).principalAndInterest).toBe(1798.65);
    expect(calculateMortgage(base({ termYears: 15 })).principalAndInterest).toBe(2531.57);
  });

  test("every output stays finite at the edges of valid input", () => {
    const base = { ...MORTGAGE_DEFAULTS };
    const cases = [
      { ...base, ratePercent: 0.0000000000001 },
      { ...base, ratePercent: 1e-9 },
      { ...base, ratePercent: 30 },
      { ...base, price: 100_000_000 },
      { ...base, termYears: 1 },
      { ...base, termYears: 40 },
    ];
    for (const input of cases) {
      const out = calculateMortgage(input);
      for (const v of Object.values(out)) if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
    }
    // A near-zero rate behaves like 0%: 320,000 over 360 months.
    expect(calculateMortgage(cases[0]).principalAndInterest).toBeCloseTo(888.89, 2);
  });

  test("0% interest divides the loan evenly", () => {
    const r = calculateMortgage(base({ price: 360_000, down: { mode: "amount", value: 0 }, ratePercent: 0 }));
    expect(r.principalAndInterest).toBe(1000);
  });

  test("20% down: no mortgage insurance even when a value is supplied", () => {
    const r = calculateMortgage({ ...MORTGAGE_DEFAULTS, price: 400_000, mortgageInsurance: { mode: "amount", value: 95 } });
    expect(r.loanAmount).toBe(320_000);
    expect(r.downPaymentPercent).toBe(20);
    expect(r.mortgageInsuranceApplies).toBe(false);
    expect(r.mortgageInsurance).toBe(0);
  });

  test("under 20% down: mortgage insurance as annual % of the loan or a monthly amount", () => {
    const pct = calculateMortgage(base({ price: 400_000, down: { mode: "percent", value: 10 }, mortgageInsurance: { mode: "percent", value: 0.5 } }));
    expect(pct.mortgageInsuranceApplies).toBe(true);
    expect(pct.mortgageInsurance).toBe(Math.round(((360_000 * 0.005) / 12) * 100) / 100);
    const amt = calculateMortgage(base({ price: 400_000, down: { mode: "percent", value: 10 }, mortgageInsurance: { mode: "amount", value: 95 } }));
    expect(amt.mortgageInsurance).toBe(95);
  });

  test("property tax as annual % of price or annual amount", () => {
    expect(calculateMortgage(base({ price: 400_000, propertyTax: { mode: "percent", value: 0.7 } })).propertyTax).toBe(233.33);
    expect(calculateMortgage(base({ propertyTax: { mode: "amount", value: 3000 } })).propertyTax).toBe(250);
  });

  test("total is the sum of the rounded monthly parts", () => {
    const r = calculateMortgage({ ...MORTGAGE_DEFAULTS, down: { mode: "percent", value: 5 } });
    const sum = r.principalAndInterest + r.propertyTax + r.insurance + r.hoa + r.mortgageInsurance;
    expect(r.total).toBe(Math.round(sum * 100) / 100);
    expect(r.insurance).toBe(150);
  });

  test("100% down: no loan, total is tax + insurance + HOA", () => {
    const r = calculateMortgage({ ...MORTGAGE_DEFAULTS, down: { mode: "percent", value: 100 }, hoaMonthly: 50 });
    expect(r.loanAmount).toBe(0);
    expect(r.principalAndInterest).toBe(0);
    expect(r.mortgageInsurance).toBe(0);
    expect(r.total).toBe(Math.round((r.propertyTax + r.insurance + 50) * 100) / 100);
  });

  test("the defaults match the spec", () => {
    expect(MORTGAGE_DEFAULTS).toEqual({
      price: 400_000,
      down: { mode: "percent", value: 20 },
      ratePercent: 6.5,
      termYears: 30,
      propertyTax: { mode: "percent", value: 0.7 },
      insuranceAnnual: 1800,
      hoaMonthly: 0,
      mortgageInsurance: { mode: "percent", value: 0.5 },
    });
  });
});

describe("mortgageInputSchema", () => {
  const ok = (i: MortgageInput) => mortgageInputSchema.safeParse(i).success;
  test("accepts the defaults", () => expect(ok(MORTGAGE_DEFAULTS)).toBe(true));
  test("rejects out-of-range values", () => {
    expect(ok({ ...MORTGAGE_DEFAULTS, down: { mode: "amount", value: 400_001 } })).toBe(false);
    expect(ok({ ...MORTGAGE_DEFAULTS, down: { mode: "percent", value: 101 } })).toBe(false);
    expect(ok({ ...MORTGAGE_DEFAULTS, ratePercent: 31 })).toBe(false);
    expect(ok({ ...MORTGAGE_DEFAULTS, termYears: 0 })).toBe(false);
    expect(ok({ ...MORTGAGE_DEFAULTS, termYears: 41 })).toBe(false);
    expect(ok({ ...MORTGAGE_DEFAULTS, hoaMonthly: -1 })).toBe(false);
    expect(ok({ ...MORTGAGE_DEFAULTS, price: 100_000_001 })).toBe(false);
    expect(ok({ ...MORTGAGE_DEFAULTS, price: Number.NaN })).toBe(false);
  });
  test("the down-payment issue points at the down field", () => {
    const r = mortgageInputSchema.safeParse({ ...MORTGAGE_DEFAULTS, down: { mode: "amount", value: 500_000 } });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path[0]).toBe("down");
  });
});

describe("parseMoneyInput", () => {
  test("reads money and numbers people type", () => {
    expect(parseMoneyInput("$400,000")).toBe(400_000);
    expect(parseMoneyInput("1,200.5")).toBe(1200.5);
    expect(parseMoneyInput(" 6.5 ")).toBe(6.5);
    expect(parseMoneyInput("0")).toBe(0);
  });
  test("anything else is null", () => {
    for (const raw of ["", ".", "abc", "-5", "1e5", "1.2.3", "$", "Infinity"]) expect(parseMoneyInput(raw)).toBeNull();
  });
});
