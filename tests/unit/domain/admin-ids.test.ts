import { describe, expect, test } from "vitest";
import { isValidRecordId } from "@/domain/admin-ids";

describe("isValidRecordId", () => {
  test.each(["cm1abc23def", "demo-0001", "a_b-C9"])("accepts %s", (id) => {
    expect(isValidRecordId(id)).toBe(true);
  });
  test.each(["", "\u0000", "a\u0000b", "a/b", "a b", "x".repeat(65), "../etc"])("rejects %j", (id) => {
    expect(isValidRecordId(id)).toBe(false);
  });
});
