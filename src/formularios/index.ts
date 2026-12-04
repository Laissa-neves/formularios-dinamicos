import { formularioSchema, type Formulario } from "@/schemas/formulario";
import cadastroCliente from "./cadastro-cliente.json";
import pesquisaSatisfacao from "./pesquisa-satisfacao.json";
import solicitacaoReembolso from "./solicitacao-reembolso.json";

// Os exemplos passam pelo mesmo schema do editor: JSON quebrado falha no build e nos testes.
export const EXEMPLOS: Formulario[] = [cadastroCliente, pesquisaSatisfacao, solicitacaoReembolso].map((json) =>
  formularioSchema.parse(json),
);

export function buscarExemplo(id: string): Formulario | undefined {
  return EXEMPLOS.find((form) => form.id === id);
}
