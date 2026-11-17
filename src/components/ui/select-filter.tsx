"use client";
// Client Component: submits as soon as the dropdown changes.

import Form from "next/form";
import { Select } from "@/components/ui/form";

/**
 * A dropdown that filters a list via the URL, e.g. /jobs?client=… or
 * /time?member=…. next/form with a string action works like a normal GET
 * form but navigates without a full page reload.
 */
export function SelectFilter({
  action,
  name,
  label,
  options,
  selected,
  keep = {},
}: {
  /** The page to navigate to, e.g. "/jobs". */
  action: string;
  /** The URL parameter, e.g. "client". */
  name: string;
  /** Accessible label, e.g. "Filter by client". */
  label: string;
  options: { value: string; label: string }[];
  selected: string;
  /** Other URL parameters to carry along, e.g. the current status tab. */
  keep?: Record<string, string>;
}) {
  return (
    <Form action={action} className="w-full sm:w-56">
      {Object.entries(keep).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <Select
        name={name}
        aria-label={label}
        defaultValue={selected}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Form>
  );
}
