import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";


export function SiteHeader() {
  
  return (
    
    <header className="sticky top-0 z-30 border-b border-white/5 bg-ink-950/80 text-white backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3.5">
        <Link href="/"><Logo tone="light" size={28} /></Link>
        <nav className="hidden gap-6 text-sm text-ink-300 sm:flex">
          <Link href="/#recursos" className="hover:text-white">Recursos</Link>
          <Link href="/#arena" className="hover:text-white">Arena</Link>
          <Link href="/pricing" className="hover:text-white">Preços</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/login" className="px-3 text-sm text-ink-300 hover:text-white">Entrar</Link>
          <ButtonLink href="/signup" size="sm">Testar grátis</ButtonLink>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-white/5 bg-ink-950 text-ink-400">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 text-sm sm:flex-row sm:items-center sm:justify-between">
        <Logo tone="light" size={22} />
        <p>Feito para academias de artes marciais em Portugal, no Brasil e no mundo.</p>
      </div>
    </footer>
  );
}
