import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormularioDinamico } from "@/components/formulario-dinamico";
import { buscarExemplo, EXEMPLOS } from "@/formularios";

export function generateStaticParams() {
  return EXEMPLOS.map((form) => ({ id: form.id }));
}

export async function generateMetadata({ params }: PageProps<"/formularios/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: buscarExemplo(id)?.titulo };
}

export default async function PaginaFormulario({ params }: PageProps<"/formularios/[id]">) {
  const { id } = await params;
  const formulario = buscarExemplo(id);
  if (!formulario) notFound();

  return (
    <div className="space-y-4">
      <p className="text-sm">
        <Link href="/" className="text-stone-600 hover:text-marca">
          Exemplos
        </Link>
        <span className="text-stone-400"> / </span>
        <Link href={`/editor?base=${formulario.id}`} className="text-stone-600 hover:text-marca">
          Abrir no editor
        </Link>
      </p>
      <FormularioDinamico formulario={formulario} />
    </div>
  );
}
