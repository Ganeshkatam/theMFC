import type { Metadata } from "next";
import { ResetPasswordClient } from "./ResetPasswordClient";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  return {
    title: rawToken?.trim() ? "Reset Password" : "Forgot Password",
  };
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{
    token?: string | string[];
    next?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  return (
    <ResetPasswordClient
      token={(rawToken || "").trim()}
      nextPath={(rawNext || "").trim()}
    />
  );
}
