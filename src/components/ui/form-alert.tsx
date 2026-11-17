import { CircleAlert, CircleCheck } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * The message box at the top of a form: an error ("Please fix…") or a
 * confirmation ("Settings saved."). role="alert" / role="status" make
 * screen readers announce it when it appears.
 */
export function FormAlert({
  tone,
  children,
}: {
  tone: "error" | "success";
  children: React.ReactNode;
}) {
  const Icon = tone === "error" ? CircleAlert : CircleCheck;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm",
        tone === "error"
          ? "border-danger/30 bg-danger-subtle text-danger"
          : "border-success/30 bg-success-subtle text-success",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </div>
  );
}
