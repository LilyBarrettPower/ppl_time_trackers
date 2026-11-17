"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form-alert";
import type { FormState } from "@/lib/validation/form-state";
import type { Member } from "@/types/domain";

/** Deactivate / reactivate a member, with the server's answer shown inline. */
export function MemberStatusForm({
  action,
  member,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  member: Pick<Member, "id" | "name" | "active">;
}) {
  const [state, formAction, isPending] = useActionState(action, {});

  return (
    <Card>
      <CardHeader
        title={member.active ? "Deactivate" : "Reactivate"}
        description={
          member.active
            ? `${member.name} won't be able to sign in or log time. Their past time stays in reports.`
            : `${member.name} will be able to sign in and log time again.`
        }
      />
      <CardContent className="space-y-3">
        {state.message && <FormAlert tone="error">{state.message}</FormAlert>}
        {state.success && <FormAlert tone="success">{state.success}</FormAlert>}
        <form action={formAction}>
          <input type="hidden" name="memberId" value={member.id} />
          <input
            type="hidden"
            name="active"
            value={member.active ? "false" : "true"}
          />
          <Button
            type="submit"
            variant={member.active ? "danger" : "secondary"}
            disabled={isPending}
          >
            {member.active ? "Deactivate member" : "Reactivate member"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
