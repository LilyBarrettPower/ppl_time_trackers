import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/auth-forms";
import { SampleModeNotice } from "@/components/auth/sample-mode-notice";
import { Card, CardContent } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form-alert";
import { isSupabaseMode } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, reason } = await searchParams;

  return (
    <>
      <h1 className="mb-6 text-center text-2xl font-semibold tracking-tight">
        Sign in
      </h1>
      {isSupabaseMode() ? (
        <Card>
          <CardContent className="space-y-4">
            {reason === "no-access" && (
              <FormAlert tone="error">
                This login doesn&apos;t have access to a business any more. Ask
                an owner or admin of your business.
              </FormAlert>
            )}
            <LoginForm next={typeof next === "string" ? next : undefined} />
          </CardContent>
        </Card>
      ) : (
        <SampleModeNotice />
      )}
    </>
  );
}
