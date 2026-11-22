import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

let env: { APP_MODE: string; NODE_ENV: string | undefined };
vi.mock("@/server/config/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/config/env")>()),
  getEnv: () => env,
}));
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));
vi.mock("@/server/email/file-email", () => ({
  listStoredEmails: async () => [
    { id: "evt-1", to: "agent@example.test", subject: "New question: Test", sentAt: "2026-11-21T12:00:00Z" },
  ],
  readStoredEmail: async () => ({
    id: "evt-1",
    to: "agent@example.test",
    subject: "New question: Test",
    sentAt: "2026-11-21T12:00:00Z",
    text: "t",
    html: "<p>t</p>",
  }),
}));

import DevMailPage from "@/app/dev/mail/page";
import DevMailMessagePage from "@/app/dev/mail/[id]/page";

const idProps = { params: Promise.resolve({ id: "evt-1" }) };

beforeEach(() => {
  notFound.mockClear();
});

describe("/dev/mail", () => {
  test("renders on the dev server in development mode", async () => {
    env = { APP_MODE: "development", NODE_ENV: "development" };
    render(await DevMailPage());
    expect(screen.getByRole("link", { name: "New question: Test" })).toBeInTheDocument();
    render(await DevMailMessagePage(idProps));
    expect(screen.getByRole("heading", { level: 1, name: "New question: Test" })).toBeInTheDocument();
  });

  test.each([
    ["a production server in development mode (hosted demo)", { APP_MODE: "development", NODE_ENV: "production" }],
    ["production mode", { APP_MODE: "production", NODE_ENV: "development" }],
    ["no NODE_ENV", { APP_MODE: "development", NODE_ENV: undefined }],
  ])("is a 404 on %s", async (_label, e) => {
    env = e;
    await expect(DevMailPage()).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(DevMailMessagePage(idProps)).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
