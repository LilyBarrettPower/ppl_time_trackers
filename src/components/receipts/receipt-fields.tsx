import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { groupByClient, type JobOption } from "@/components/time/job-options";

/** Date, job and note: shared by adding and editing a receipt. */
export function ReceiptFields({
  jobs,
  errors,
  defaults,
}: {
  jobs: JobOption[];
  errors?: Record<string, string>;
  defaults: { date: string; jobId: string; note: string };
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Date on the receipt" error={errors?.date}>
        {(props) => (
          <Input
            name="date"
            type="date"
            defaultValue={defaults.date}
            {...props}
          />
        )}
      </Field>
      <Field label="Job (optional)" error={errors?.jobId}>
        {(props) => (
          <Select name="jobId" defaultValue={defaults.jobId} {...props}>
            <option value="">No job</option>
            {groupByClient(jobs).map(([client, options]) => (
              <optgroup key={client} label={client}>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        )}
      </Field>
      <Field
        label="Note (optional)"
        error={errors?.note}
        className="sm:col-span-2"
      >
        {(props) => (
          <Textarea
            name="note"
            rows={2}
            maxLength={500}
            placeholder="e.g. Mitre 10, timber for the deck"
            defaultValue={defaults.note}
            {...props}
          />
        )}
      </Field>
    </div>
  );
}
