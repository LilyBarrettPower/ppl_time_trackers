"use client";

import { useActionState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { FormAlert } from "@/components/ui/form-alert";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/domain/team";
import type { FormState } from "@/lib/validation/form-state";
import type { Member, MemberRole } from "@/types/domain";

export function MemberForm({
  action,
  member,
  roles,
  submitLabel,
  askPassword = false,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  /** The member being edited; omit when adding someone. */
  member?: Member;
  /** Roles the current user may give (admins can't make owners). */
  roles: MemberRole[];
  submitLabel: string;
  /** Ask for a starting password (adding someone, with real logins on). */
  askPassword?: boolean;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const value = (name: string, saved: string) => state.values?.[name] ?? saved;
  const error = (name: string) => state.errors?.[name];

  const role = value("role", member?.role ?? "member");
  const hasErrors =
    state.message || (state.errors && Object.keys(state.errors).length > 0);

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {hasErrors && (
        <FormAlert tone="error">
          {state.message ?? "Please fix the highlighted fields."}
        </FormAlert>
      )}

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={error("name")}>
            {(props) => (
              <Input
                name="name"
                defaultValue={value("name", member?.name ?? "")}
                autoFocus={!member}
                autoComplete="off"
                {...props}
              />
            )}
          </Field>
          <Field
            label="Email"
            error={error("email")}
            hint="They'll sign in with this once logins arrive."
          >
            {(props) => (
              <Input
                name="email"
                type="email"
                defaultValue={value("email", member?.email ?? "")}
                autoComplete="off"
                {...props}
              />
            )}
          </Field>
          {askPassword && (
            <Field
              label="Starting password"
              error={error("password")}
              className="sm:col-span-2"
              hint="At least 8 characters. Give it to them privately; they can change it under Settings → Account."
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
          )}
          <Field
            label="Role"
            error={error("role")}
            className="sm:col-span-2"
            hint={
              // Spans, not a list: Field puts hints inside a <p>, which
              // can't contain block elements like <ul>.
              <>
                {roles.map((r) => (
                  <span key={r} className="mt-0.5 block">
                    <span className="font-medium text-foreground">
                      {ROLE_LABELS[r]}:
                    </span>{" "}
                    {ROLE_DESCRIPTIONS[r]}
                  </span>
                ))}
              </>
            }
          >
            {(props) => (
              <Select name="role" defaultValue={role} {...props}>
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <ButtonLink href="/settings/team" variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
