import type { Metadata } from "next";
import { Editor } from "@/components/editor";
import { buscarExemplo } from "@/formularios";
import { FORMULARIO_VAZIO } from "@/lib/editor";

export const metadata: Metadata = { title: "Editor" };

export default async function PaginaEditor({ searchParams }: PageProps<"/editor">) {
  const { base } = await searchParams;
  const inicial = (typeof base === "string" && buscarExemplo(base)) || FORMULARIO_VAZIO;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Editor de formulário</h1>
        <p className="mt-1 text-sm text-stone-600">
          Adicione, reordene e configure os campos. A pré-visualização ao lado usa o mesmo renderizador e a mesma
          validação dos exemplos.
        </p>
      </div>
      <Editor key={inicial.id} inicial={inicial} />
    </div>
  );
}
