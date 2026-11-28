import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-ink-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{
            background:
              "radial-gradient(60% 50% at 20% 10%, rgb(51 85 255 / 0.35), transparent 70%), radial-gradient(50% 40% at 90% 90%, rgb(242 179 61 / 0.18), transparent 70%)",
          }}
        />
        <Link href="/" className="relative">
          <Logo tone="light" />
        </Link>
        <div className="relative max-w-md">
          <p className="font-display text-5xl leading-[1.05] font-bold tracking-wide">
            O centro digital da sua academia.
          </p>
          <p className="mt-4 text-ink-300">
            Turmas, presença, graduações, comunidade e o telão que celebra cada conquista — em um só lugar.
          </p>
        </div>
        <p className="relative text-xs text-ink-500">© MATFLOW</p>
      </aside>
      <main className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm animate-rise">
          <Link href="/" className="mb-10 inline-block lg:hidden">
            <Logo />
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
