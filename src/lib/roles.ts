import type { Role } from "@/types/database";

/** Mirrors public.internal_can_manage in the database (which is the real enforcement). */
export function manageableRoles(caller: Role): Role[] {
  switch (caller) {
    case "SYSADMIN":
      return ["ADMIN", "MANAGER", "STAFF"];
    case "ADMIN":
      return ["MANAGER", "STAFF"];
    case "MANAGER":
      return ["STAFF"];
    default:
      return [];
  }
}

export const canManage = (caller: Role, target: Role) => manageableRoles(caller).includes(target);

export const ROLE_LABEL: Record<Role, string> = {
  SYSADMIN: "System admin",
  ADMIN: "Owner",
  MANAGER: "Manager / storekeeper",
  STAFF: "Bar / front-desk staff",
};
