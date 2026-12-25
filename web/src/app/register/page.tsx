import type { Metadata } from "next";
import { CustomerAuthForm } from "../login/CustomerAuthForm";

export const metadata: Metadata = {
  title: "Create Account",
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  return <CustomerAuthForm mode="register" nextPath={rawNext || ""} />;
}
