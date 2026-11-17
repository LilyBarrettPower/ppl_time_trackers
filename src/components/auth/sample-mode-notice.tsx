import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Shown on the login pages when no Supabase project is configured. */
export function SampleModeNotice() {
  return (
    <Card>
      <CardContent className="space-y-4 text-center">
        <p className="text-sm text-muted">
          The app is running with sample data, so there are no logins. Use
          “Viewing as” to switch between people. Add your Supabase settings to{" "}
          <code>.env.local</code> to turn on real accounts.
        </p>
        <ButtonLink href="/">Open the app</ButtonLink>
      </CardContent>
    </Card>
  );
}
