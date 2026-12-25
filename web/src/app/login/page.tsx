import type { Metadata } from "next";
import { CustomerAuthForm } from "./CustomerAuthForm";

export const metadata: Metadata = {
  title: "Sign In",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string | string[];
    reason?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const rawReason = Array.isArray(params.reason) ? params.reason[0] : params.reason;
  return (
    <CustomerAuthForm
      mode="login"
      nextPath={rawNext || ""}
      reason={rawReason === "session-expired" ? "session-expired" : undefined}
    />
  );
}
