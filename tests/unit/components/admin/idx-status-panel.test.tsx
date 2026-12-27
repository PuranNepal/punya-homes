import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IdxStatusPanel } from "@/components/admin/IdxStatusPanel";

const env = {
  PROPERTY_DATA_PROVIDER: "mock",
  IDX_INTEGRATION_KIND: undefined,
  IDX_AUTHORIZATION_CONFIRMED: false,
} as const;

describe("IdxStatusPanel", () => {
  it("lists the reasons the site is private and says no credentials are defined", () => {
    const { container } = render(
      <IdxStatusPanel env={env} access={{ isPublic: false, reasons: ["APP_MODE is not production"] }} />,
    );
    expect(screen.getByText("APP_MODE is not production")).toBeInTheDocument();
    expect(screen.getByText("No IDX credentials are defined yet (decision D5).")).toBeInTheDocument();
    expect(screen.getByText("mock")).toBeInTheDocument();
    expect(screen.getByText("Not set")).toBeInTheDocument();
    expect(screen.getByText("Private")).toBeInTheDocument();
    expect(container.textContent).not.toContain("TOKEN_SIGNING_SECRET");
    expect(container.textContent).not.toContain("SITE_ACCESS_PASSWORD");
  });

  it("shows the kind, authorization and Public access", () => {
    render(
      <IdxStatusPanel
        env={{ PROPERTY_DATA_PROVIDER: "authorized_idx", IDX_INTEGRATION_KIND: "widget", IDX_AUTHORIZATION_CONFIRMED: true }}
        access={{ isPublic: true, reasons: [] }}
      />,
    );
    expect(screen.getByText("authorized_idx")).toBeInTheDocument();
    expect(screen.getByText("widget")).toBeInTheDocument();
    expect(screen.getByText("Yes")).toBeInTheDocument();
    expect(screen.getByText("Public")).toBeInTheDocument();
  });
});
