/**
 * Where to go after an action. Only same-site paths are allowed. Otherwise
 * a crafted link (e.g. /login?next=https://evil.example) could bounce
 * people to another website after they log in: an "open redirect".
 */
export function safeReturnPath(
  value: string | null | undefined,
  fallback: string,
): string {
  return value &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.startsWith("/\\")
    ? value
    : fallback;
}
