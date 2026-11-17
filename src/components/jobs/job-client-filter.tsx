"use client";
// Client Component: submits as soon as the dropdown changes.

import Form from "next/form";
import { Select } from "@/components/ui/form";
import type { Client } from "@/types/domain";

/**
 * Client dropdown for the jobs list. next/form with a string action works
 * like a normal GET form (the choice goes into the URL as ?client=…) but
 * navigates without a full page reload.
 */
export function JobClientFilter({
  clients,
  selected,
  status,
}: {
  clients: Pick<Client, "id" | "name">[];
  selected: string;
  /** Carried along so changing client keeps the current status tab. */
  status: string;
}) {
  return (
    <Form action="/jobs" className="w-full sm:w-64">
      <input type="hidden" name="status" value={status} />
      <Select
        name="client"
        aria-label="Filter by client"
        defaultValue={selected}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        <option value="">All clients</option>
        {clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
    </Form>
  );
}
