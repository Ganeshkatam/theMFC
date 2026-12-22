import type { Metadata } from "next";
import { CustomerAuthForm } from "../login/CustomerAuthForm";

export const metadata: Metadata = {
  title: "Create Account",
};

export default function RegisterPage() {
  return <CustomerAuthForm mode="register" />;
}
