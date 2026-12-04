import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Providers } from "./providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Formulários dinâmicos", template: "%s | Formulários dinâmicos" },
  description: "Formulários montados a partir de um schema JSON, com validação Zod e revisão por IA.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-10 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow"
        >
          Pular para o conteúdo
        </a>
        <header className="border-b border-stone-200 bg-white">
          <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 text-sm">
            <Link href="/" className="font-semibold text-stone-900">
              Formulários dinâmicos
            </Link>
            <Link href="/" className="text-stone-600 hover:text-marca">
              Exemplos
            </Link>
            <Link href="/editor" className="text-stone-600 hover:text-marca">
              Editor
            </Link>
          </nav>
        </header>
        <Providers>
          <main id="conteudo" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
            {children}
          </main>
        </Providers>
        <footer className="border-t border-stone-200 bg-white">
          <p className="mx-auto max-w-6xl px-4 py-4 text-sm text-stone-600">
            Projeto de estudo. Todos os dados dos exemplos são fictícios.
          </p>
        </footer>
      </body>
    </html>
  );
}
