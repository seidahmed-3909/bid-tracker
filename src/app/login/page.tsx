import type { Metadata } from "next";
import { getAuthMode } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

// Read the password setting at request time, not at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in — BidPulse",
};

export default function LoginPage() {
  return <LoginForm setupRequired={getAuthMode() === "unconfigured"} />;
}
