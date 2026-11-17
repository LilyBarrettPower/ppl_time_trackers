import { AppLogo } from "@/components/layout/app-logo";

/** Login and sign-up pages: a centred card, no app navigation. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="mb-8">
        <AppLogo />
      </div>
      <main className="w-full max-w-sm">{children}</main>
    </div>
  );
}
