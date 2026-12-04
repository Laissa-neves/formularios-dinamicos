import Link from "next/link";
import { EXEMPLOS } from "@/formularios";

const TIPOS: Record<string, string> = {
  texto: "texto",
  numero: "número",
  data: "data",
  selecao: "seleção",
  multipla: "múltipla escolha",
  upload: "upload",
};

export default function Inicio() {
  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold text-stone-900">Formulários a partir de um schema JSON</h1>
        <p className="mt-2 text-stone-600">
          Cada formulário abaixo é um arquivo JSON. A tela monta os campos, o schema Zod de validação sai do mesmo
          JSON e o envio devolve o JSON preenchido. A IA lê a descrição dos campos para sugerir valores e apontar
          respostas inconsistentes.
        </p>
      </div>

      <ul className="grid gap-4 md:grid-cols-3">
        {EXEMPLOS.map((form) => {
          const tipos = [...new Set(form.campos.map((c) => TIPOS[c.tipo]))];
          const condicionais = form.campos.filter((c) => c.condicao).length;
          return (
            <li key={form.id} className="flex flex-col rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-stone-900">{form.titulo}</h2>
              <p className="mt-1 flex-1 text-sm text-stone-600">{form.descricao}</p>
              <p className="mt-3 text-xs text-stone-500">
                {form.campos.length} campos, {condicionais} condicionais. Tipos: {tipos.join(", ")}.
              </p>
              <div className="mt-4 flex gap-3 text-sm font-medium">
                <Link href={`/formularios/${form.id}`} className="text-marca hover:underline">
                  Preencher
                </Link>
                <Link href={`/editor?base=${form.id}`} className="text-stone-600 hover:text-marca hover:underline">
                  Abrir no editor
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="text-sm text-stone-600">
        Ou comece do zero no{" "}
        <Link href="/editor" className="font-medium text-marca hover:underline">
          editor visual
        </Link>
        .
      </p>
    </div>
  );
}
