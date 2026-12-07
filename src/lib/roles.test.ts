import { describe, expect, it } from "vitest";
import { canManage, manageableRoles } from "./roles";

describe("role hierarchy", () => {
  it("SYSADMIN -> ADMIN, MANAGER, STAFF", () => {
    expect(manageableRoles("SYSADMIN")).toEqual(["ADMIN", "MANAGER", "STAFF"]);
  });
  it("ADMIN -> MANAGER, STAFF only", () => {
    expect(manageableRoles("ADMIN")).toEqual(["MANAGER", "STAFF"]);
    expect(canManage("ADMIN", "ADMIN")).toBe(false);
    expect(canManage("ADMIN", "SYSADMIN")).toBe(false);
  });
  it("MANAGER -> STAFF only", () => {
    expect(manageableRoles("MANAGER")).toEqual(["STAFF"]);
    expect(canManage("MANAGER", "MANAGER")).toBe(false);
  });
  it("STAFF manages nobody", () => {
    expect(manageableRoles("STAFF")).toEqual([]);
  });
});
