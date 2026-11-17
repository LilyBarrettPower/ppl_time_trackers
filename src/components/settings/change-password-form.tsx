"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { FormAlert } from "@/components/ui/form-alert";
import { changePassword } from "@/lib/auth/actions";

export function ChangePasswordForm() {
  const [state, formAction, isPending] = useActionState(changePassword, {});
  const error = (name: string) => state.errors?.[name];

  return (
    <Card>
      <CardHeader title="Change password" />
      <CardContent>
        <form action={formAction} className="space-y-4" noValidate>
          {state.message && <FormAlert tone="error">{state.message}</FormAlert>}
          {state.success && (
            <FormAlert tone="success">{state.success}</FormAlert>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="New password"
              error={error("password")}
              hint="At least 8 characters."
            >
              {(props) => (
                <Input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  {...props}
                />
              )}
            </Field>
            <Field label="Confirm new password" error={error("confirm")}>
              {(props) => (
                <Input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  {...props}
                />
              )}
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Change password"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
