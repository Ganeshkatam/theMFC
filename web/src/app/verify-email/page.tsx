import type { Metadata } from "next";
import { VerifyEmailClient } from "./VerifyEmailClient";

export const metadata: Metadata = {
  title: "Verify Email",
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; next?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  return (
    <VerifyEmailClient
      token={(rawToken || "").trim()}
      nextPath={(rawNext || "").trim()}
    />
  );
}
