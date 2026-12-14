import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { MortgageCalculator } from "@/components/mortgage/MortgageCalculator";
import { priceFromParam } from "@/components/mortgage/price-param";

const total = () => screen.getByTestId("mortgage-total").textContent;
const results = () => screen.getByRole("region", { name: "Estimated monthly payment" });

async function replace(label: string, value: string) {
  const input = screen.getByLabelText(label, { exact: true });
  await userEvent.clear(input);
  if (value) await userEvent.type(input, value);
  return input;
}

describe("MortgageCalculator", () => {
  test("default render: a total, every output labeled Estimated, disclaimer and rate note verbatim", () => {
    render(<MortgageCalculator initialPrice={400_000} />);
    expect(total()).toMatch(/^\$[\d,]+$/);
    const labels = within(results()).getAllByRole("term").map((t) => t.textContent ?? "");
    expect(labels.length).toBeGreaterThanOrEqual(4);
    for (const l of labels) expect(l.startsWith("Estimated")).toBe(true);
    expect(
      screen.getByText(
        "Estimates only. This is not a loan offer, pre-approval, or financing commitment. Consult a licensed lender for actual terms.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Example rate only, not a current market rate. Enter the rate a lender quotes you.")).toBeInTheDocument();
    expect(screen.getByLabelText("Home price", { exact: true })).toHaveValue("400,000");
  });

  test("typing a new price updates the total", async () => {
    render(<MortgageCalculator initialPrice={400_000} />);
    const before = total();
    await replace("Home price", "$500,000");
    expect(total()).not.toBe(before);
  });

  test("an empty price shows an error and dashes", async () => {
    render(<MortgageCalculator initialPrice={400_000} />);
    const input = await replace("Home price", "");
    expect(screen.getByText("Please enter a home price.")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(total()).toBe("—");
    expect(results().textContent).not.toMatch(/NaN|Infinity/);
  });

  test("mortgage insurance appears only under 20% down", async () => {
    render(<MortgageCalculator initialPrice={400_000} />);
    expect(screen.queryByLabelText("Mortgage insurance", { exact: true })).toBeNull();
    await replace("Down payment", "10");
    expect(screen.getByLabelText("Mortgage insurance", { exact: true })).toBeInTheDocument();
    expect(within(results()).getByText("Estimated mortgage insurance")).toBeInTheDocument();
    await replace("Down payment", "20");
    expect(screen.queryByLabelText("Mortgage insurance", { exact: true })).toBeNull();
  });

  test("switching the down payment to dollars keeps the same amount", async () => {
    render(<MortgageCalculator initialPrice={400_000} />);
    await userEvent.click(screen.getByRole("radio", { name: "Down payment in dollars" }));
    expect(screen.getByLabelText("Down payment", { exact: true })).toHaveValue("80,000");
    await userEvent.click(screen.getByRole("radio", { name: "Down payment in percent" }));
    expect(screen.getByLabelText("Down payment", { exact: true })).toHaveValue("20");
  });

  test("a dollar down payment above the price is an error", async () => {
    render(<MortgageCalculator initialPrice={400_000} />);
    await userEvent.click(screen.getByRole("radio", { name: "Down payment in dollars" }));
    await replace("Down payment", "450000");
    expect(screen.getByText("Down payment can't be more than the home price.")).toBeInTheDocument();
    expect(total()).toBe("—");
  });

  test("custom term: a Years field, and 0 is an error", async () => {
    render(<MortgageCalculator initialPrice={400_000} />);
    await userEvent.selectOptions(screen.getByLabelText("Loan term"), "custom");
    await replace("Years", "0");
    expect(screen.getByText("Enter a term from 1 to 40 years.")).toBeInTheDocument();
    await replace("Years", "25");
    expect(total()).toMatch(/^\$/);
  });

  test("0% interest still gives a payment", async () => {
    render(<MortgageCalculator initialPrice={400_000} />);
    await replace("Interest rate", "0");
    expect(total()).toMatch(/^\$[\d,]+$/);
  });
});

describe("priceFromParam", () => {
  test("a valid price is used", () => expect(priceFromParam("350000")).toBe(350_000));
  test("anything else falls back to 400,000", () => {
    for (const v of ["abc", "-5", "1e12", "", "0", undefined, ["1", "2"]]) expect(priceFromParam(v)).toBe(400_000);
  });
});
