import type { FormularioPreenchido } from "@/schemas/formulario";
import type { RespostaIa } from "@/schemas/ia";

export class ErroApi extends Error {
  constructor(
    public status: number,
    message: string,
    public erros: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function postar<T>(caminho: string, corpo: unknown): Promise<T> {
  const resposta = await fetch(caminho, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  const json = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new ErroApi(resposta.status, json?.error ?? "Erro inesperado.", json?.erros ?? {});
  return json as T;
}

export interface RespostaEnvio {
  recebidoEm: string;
  payload: FormularioPreenchido;
}

export const api = {
  enviar: (preenchido: FormularioPreenchido) => postar<RespostaEnvio>("/api/enviar", preenchido),
  analisar: (preenchido: FormularioPreenchido) => postar<RespostaIa>("/api/ia", preenchido),
};
