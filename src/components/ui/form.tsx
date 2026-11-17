/**
 * Form controls. Used from Stage 4 onwards; previewed on /ui-kit.
 *
 * Each control is a thin wrapper around the native HTML element. Native
 * elements give us keyboard support, accessibility and mobile-friendly
 * pickers (date, select) for free.
 */
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const controlStyles = cn(
  "block w-full rounded-lg border border-border bg-surface px-3 text-sm shadow-sm",
  "placeholder:text-muted/70",
  "focus:border-accent focus:outline-2 focus:outline-accent/30",
  "disabled:cursor-not-allowed disabled:opacity-60",
  "aria-invalid:border-danger aria-invalid:focus:outline-danger/30",
);

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(controlStyles, "h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={3}
      className={cn(controlStyles, "py-2", className)}
      {...props}
    />
  );
}

/**
 * Dollar amount input. A text field (not type="number", which mangles
 * values like "85.50" and adds spinner arrows) with inputMode="decimal"
 * so phones still show a numeric keypad.
 */
export function MoneyInput({
  className,
  ...props
}: Omit<ComponentProps<"input">, "type">) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted">
        $
      </span>
      <Input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className={cn("pl-7 tabular-nums", className)}
        {...props}
      />
    </div>
  );
}

/** A checkbox with its label (and optional description) beside it. */
export function Checkbox({
  label,
  description,
  className,
  id,
  ...props
}: Omit<ComponentProps<"input">, "type"> & {
  label: ReactNode;
  description?: ReactNode;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div className={cn("flex gap-3", className)}>
      <input
        type="checkbox"
        id={inputId}
        className="mt-0.5 size-4 shrink-0 accent-accent"
        {...props}
      />
      <div>
        <label htmlFor={inputId} className="text-sm font-medium">
          {label}
        </label>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
    </div>
  );
}

/**
 * Why the `key`? After a form action, React resets the form, and a
 * <select> resets to the option it was FIRST rendered with, ignoring a
 * newer defaultValue. So after a failed save, a role you'd changed to
 * "Admin" would jump back to "Member". Keying on defaultValue gives the
 * select a fresh start whenever its default changes, so it shows the
 * value the server sent back.
 */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      key={String(props.defaultValue)}
      className={cn(controlStyles, "h-10 pr-8", className)}
      {...props}
    />
  );
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label className={cn("block text-sm font-medium", className)} {...props} />
  );
}

/**
 * Label + control + hint/error, wired together for screen readers.
 *
 * Pass a render function so the field can hand the control its `id` and
 * `aria-*` attributes:
 *
 *   <Field label="Name" error={errors.name}>
 *     {(props) => <Input name="name" {...props} />}
 *   </Field>
 */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (controlProps: {
    id: string;
    "aria-invalid"?: true;
    "aria-describedby"?: string;
  }) => ReactNode;
}) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": message ? messageId : undefined,
      })}
      {message && (
        <p
          id={messageId}
          className={cn("text-sm", error ? "text-danger" : "text-muted")}
        >
          {message}
        </p>
      )}
    </div>
  );
}
