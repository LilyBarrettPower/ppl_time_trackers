import type { Metadata } from "next";
import { SignupForm } from "@/components/auth/auth-forms";
import { SampleModeNotice } from "@/components/auth/sample-mode-notice";
import { Card, CardContent } from "@/components/ui/card";
import { isSupabaseMode } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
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
            <SignupForm />
          </CardContent>
        </Card>
      ) : (
        <SampleModeNotice />
      )}
    </>
  );
}
