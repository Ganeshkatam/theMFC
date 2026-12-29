import type { GenderValue, OperationalRole } from "@/lib/api";

export interface StaffMembershipSummary {
  id: string;
  userId: string;
  branchId: string;
  branchName?: string;
  role: OperationalRole;
  status: "invited" | "active" | "suspended" | "revoked";
  extraPermissions?: string[];
  userName?: string;
  userEmail?: string;
  userActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffDirectoryMember {
  id: string;
  name: string;
  email: string;
  role: "owner" | "manager";
  branchId: string | null;
  gender?: GenderValue | null;
  active: boolean;
  createdAt: string;
  activeSessionCount?: number;
  lastLoginAt?: string | null;
  memberships?: StaffMembershipSummary[];
}

export interface StaffInvitationRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  branchId: string;
  branchName: string;
  role: OperationalRole;
  status: "pending" | "accepted" | "expired" | "revoked";
  invitedByEmail: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface AuthzAuditLogEntry {
  id: string;
  actorId: string | null;
  actorEmail: string;
  targetUserId: string | null;
  targetEmail: string | null;
  targetName: string | null;
  branchId: string | null;
  branchName: string;
  action: string;
  previousState: Record<string, unknown> | null;
  newState: Record<string, unknown> | null;
  reason: string | null;
  createdAt: string;
}

export const OPERATIONAL_ROLE_META: Record<
  OperationalRole,
  { label: string; short: string; access: string; badgeClass: string }
> = {
  branch_manager: {
    label: "Branch Manager",
    short: "Branch Mgr",
    access: "Orders, Kitchen, Pickup, Deliveries, Tables & Pricing (this branch)",
    badgeClass: "border-[#F4CFB3] bg-[#FFF4EB] text-[#C94708]",
  },
  order_handover_staff: {
    label: "Order & Handover Staff",
    short: "Handover",
    access: "Orders & Pickup handover (this branch)",
    badgeClass: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
  },
  kitchen_staff: {
    label: "Kitchen Staff",
    short: "Kitchen",
    access: "Kitchen Display Queue only (this branch)",
    badgeClass: "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663B]",
  },
};

export const STATUS_BADGE_CLASS: Record<string, string> = {
  active: "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663B]",
  invited: "border-[#F6D5A8] bg-[#FFF4E5] text-[#9A4D00]",
  pending: "border-[#F6D5A8] bg-[#FFF4E5] text-[#9A4D00]",
  accepted: "border-[#C9E7D4] bg-[#EAF6EE] text-[#14663B]",
  suspended: "border-[#F6D5A8] bg-[#FFF4E5] text-[#9A4D00]",
  expired: "border-border bg-subtle text-muted",
  revoked: "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]",
  inactive: "border-[#F3C8CD] bg-[#FCECED] text-[#991B1B]",
};

export function formatStaffDisplayName(raw?: string | null): string {
  const clean = (raw || "").trim();
  if (!clean) return "Staff Member";
  return clean
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getStaffInitials(name?: string | null, email?: string | null): string {
  const src = (name || email || "S").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export function formatAuditAction(action: string): string {
  return action
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatDateTimeShort(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
