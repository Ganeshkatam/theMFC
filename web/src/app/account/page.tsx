import type { Metadata } from "next";
import { AccountClient, type AccountTab } from "./AccountClient";

const VALID_TABS = new Set<AccountTab>([
  "overview",
  "orders",
  "reservations",
  "addresses",
  "notifications",
  "profile",
  "security",
]);

export const metadata: Metadata = {
  title: "My Account",
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const initialTab: AccountTab =
    tab && VALID_TABS.has(tab as AccountTab) ? (tab as AccountTab) : "overview";
  return <AccountClient initialTab={initialTab} />;
}
