import type { Metadata } from "next";
import { CustomerAuthForm } from "./CustomerAuthForm";

export const metadata: Metadata = {
  title: "Sign In",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  return <CustomerAuthForm mode="login" nextPath={rawNext || ""} />;
}
