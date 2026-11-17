import { LogOut } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ChangePasswordForm } from "@/components/settings/change-password-form";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { signOut } from "@/lib/auth/actions";
import { ROLE_LABELS } from "@/lib/domain/team";
import { getCurrentMember } from "@/lib/session/current-member";
import { isSupabaseMode } from "@/lib/supabase/config";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const me = await getCurrentMember();
  const loginsOn = isSupabaseMode();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Settings"
        description="Business details, GST, rates and team members."
      />
      <SettingsTabs active="account" />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Your account" />
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm">
              <p className="font-medium">{me.name}</p>
              <p className="text-muted">
                {me.email} · {ROLE_LABELS[me.role]}
              </p>
            </div>
            {loginsOn && (
              <form action={signOut}>
                <Button type="submit" variant="secondary">
                  <LogOut className="size-4" aria-hidden />
                  Sign out
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
        {loginsOn ? (
          <ChangePasswordForm />
        ) : (
          <p className="text-sm text-muted">
            The app is using sample data, so there are no passwords. Add your
            Supabase settings to turn on real logins.
          </p>
        )}
      </div>
    </div>
  );
}
