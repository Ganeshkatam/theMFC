import type { Metadata } from "next";
import { ForgotPasswordView } from "@/components/auth/ForgotPasswordView";
import { NewPasswordView } from "@/components/auth/NewPasswordView";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  return {
    title: rawToken?.trim() ? "Create New Password" : "Forgot Password",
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
  const token = (rawToken || "").trim();
  const nextPath = (rawNext || "").trim();

  if (token) {
    return <NewPasswordView token={token} nextPath={nextPath} />;
  }
  return <ForgotPasswordView nextPath={nextPath} />;
}
