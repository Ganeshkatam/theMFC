import type { Metadata } from "next";
import { CustomerAuthForm } from "./CustomerAuthForm";

export const metadata: Metadata = {
  title: "Sign In",
};

export default function LoginPage() {
  return <CustomerAuthForm mode="login" />;
}
