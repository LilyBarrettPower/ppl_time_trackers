"use client";
// Client Component: submitting as soon as the dropdown changes needs an
// onChange handler, which only runs in the browser.

import { ChevronsUpDown } from "lucide-react";
import { useTransition } from "react";
import { switchMember } from "@/lib/session/actions";
import { cn } from "@/lib/cn";
import type { Member, MemberRole } from "@/types/domain";
import { Avatar } from "./avatar";

const ROLE_LABEL: Record<MemberRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export function MemberSwitcherForm({
  members,
  current,
  compact = false,
}: {
  /** Only the fields we need, to keep the data sent to the browser small. */
  members: Pick<Member, "id" | "name">[];
  current: Pick<Member, "id" | "name" | "role">;
  /** Compact = avatar only (mobile header). */
  compact?: boolean;
}) {
  // useTransition gives us an "isPending" flag while the server responds.
  const [isPending, startTransition] = useTransition();

  return (
    <form
      action={(formData) => startTransition(() => switchMember(formData))}
      className={cn("relative", isPending && "opacity-60")}
    >
      {/* The visible part: avatar, name and role. */}
      <div
        className={cn(
          "pointer-events-none flex items-center gap-3",
          !compact && "rounded-lg border border-border px-2.5 py-2",
        )}
      >
        <Avatar name={current.name} />
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {current.name}
              </span>
              <span className="block text-xs text-muted">
                Viewing as · {ROLE_LABEL[current.role]}
              </span>
            </span>
            <ChevronsUpDown className="size-4 text-muted" aria-hidden />
          </>
        )}
      </div>

      {/*
        An invisible native <select> stretched over the top. Clicking
        anywhere opens the browser's own picker — a proper wheel on
        phones — and keyboard and screen reader support come free.
      */}
      <select
        name="memberId"
        aria-label="Viewing as"
        defaultValue={current.id}
        disabled={isPending}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      >
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </form>
  );
}
