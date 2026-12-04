import type { z } from "zod";

// Primeira mensagem de cada caminho, no formato "campos.2.rotulo" ou "email".
export function errosPorCaminho(issues: z.core.$ZodIssue[]): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const issue of issues) {
    const caminho = issue.path.map(String).join(".") || "_";
    erros[caminho] ??= issue.message;
  }
  return erros;
}

export const LIMITE_CORPO = 200_000;

// Lê o JSON do corpo com limite de tamanho. Devolve undefined se não for JSON válido.
export async function lerJson(request: Request): Promise<{ ok: true; corpo: unknown } | { ok: false; status: number; error: string }> {
  const texto = await request.text();
  if (texto.length > LIMITE_CORPO) return { ok: false, status: 413, error: "Corpo da requisição grande demais." };
  try {
    return { ok: true, corpo: JSON.parse(texto) };
  } catch {
    return { ok: false, status: 400, error: "O corpo precisa ser um JSON válido." };
  }
}
