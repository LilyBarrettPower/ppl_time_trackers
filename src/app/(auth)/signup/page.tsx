import type { Metadata } from "next";
import { connection } from "next/server";
import { SignupForm } from "@/components/auth/auth-forms";
import { SampleModeNotice } from "@/components/auth/sample-mode-notice";
import { Card, CardContent } from "@/components/ui/card";
import { turnstileSiteKey } from "@/lib/auth/turnstile";
import { isSupabaseMode } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage() {
  // Read the Turnstile site key when a request arrives, not at build time.
  // Otherwise the local TEST key could be baked into the deployed page.
  await connection();

  return (
    <>
      <h1 className="mb-2 text-center text-2xl font-semibold tracking-tight">
        Create your account
      </h1>
      <p className="mb-6 text-center text-sm text-muted">
        You&apos;ll be the owner of your business, and can add your team after.
      </p>
      {isSupabaseMode() ? (
        <Card>
          <CardContent>
            <SignupForm turnstileSiteKey={turnstileSiteKey()} />
          </CardContent>
        </Card>
      ) : (
        <SampleModeNotice />
      )}
    </>
  );
}
