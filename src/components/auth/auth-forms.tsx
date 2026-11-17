"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { FormAlert } from "@/components/ui/form-alert";
import { signIn, signUp } from "@/lib/auth/actions";
import { TURNSTILE_ACTION } from "@/lib/auth/turnstile";
import { TurnstileWidget } from "./turnstile-widget";

export function LoginForm({ next }: { next?: string }) {
  const [state, formAction, isPending] = useActionState(signIn, {});
  const error = (name: string) => state.errors?.[name];

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.message && <FormAlert tone="error">{state.message}</FormAlert>}
      {next && <input type="hidden" name="next" value={next} />}
      <Field label="Email" error={error("email")}>
        {(props) => (
          <Input
            name="email"
            type="email"
            autoComplete="email"
            autoFocus
            defaultValue={state.values?.email ?? ""}
            {...props}
          />
        )}
      </Field>
      <Field label="Password" error={error("password")}>
        {(props) => (
          <Input
            name="password"
            type="password"
            autoComplete="current-password"
            {...props}
          />
        )}
      </Field>
      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="text-center text-sm text-muted">
        New here?{" "}
        <Link
          href="/signup"
          className="font-medium text-accent hover:underline"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function SignupForm({
  turnstileSiteKey,
}: {
  /** Cloudflare Turnstile site key; null when the check is switched off. */
  turnstileSiteKey: string | null;
}) {
  const [state, formAction, isPending] = useActionState(signUp, {});
  const error = (name: string) => state.errors?.[name];
  const value = (name: string) => state.values?.[name] ?? "";

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {(state.message || state.errors) && (
        <FormAlert tone="error">
          {state.message ?? "Please fix the highlighted fields."}
        </FormAlert>
      )}
      <Field label="Business name" error={error("businessName")}>
        {(props) => (
          <Input
            name="businessName"
            autoComplete="organization"
            autoFocus
            defaultValue={value("businessName")}
            {...props}
          />
        )}
      </Field>
      <Field label="Your name" error={error("name")}>
        {(props) => (
          <Input
            name="name"
            autoComplete="name"
            defaultValue={value("name")}
            {...props}
          />
        )}
      </Field>
      <Field label="Email" error={error("email")}>
        {(props) => (
          <Input
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={value("email")}
            {...props}
          />
        )}
      </Field>
      <Field
        label="Password"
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
      {turnstileSiteKey && (
        <TurnstileWidget
          siteKey={turnstileSiteKey}
          action={TURNSTILE_ACTION}
          resetSignal={state}
        />
      )}
      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? "Creating your account…" : "Create account"}
      </Button>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
