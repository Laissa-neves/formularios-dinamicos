import { z } from "zod";

// Formato que a IA devolve. No modo real é a saída estruturada do modelo;
// o valor sugerido é sempre texto e o servidor converte para o tipo do campo.
export const respostaModeloSchema = z.object({
  sugestoes: z.array(
    z.object({
      campo: z.string().describe("id do campo vazio"),
      valor: z.string().describe("valor sugerido; em múltipla escolha, os valores das opções separados por vírgula"),
      motivo: z.string().describe("uma frase explicando a sugestão"),
    }),
  ),
  inconsistencias: z.array(
    z.object({
      campo: z.string().describe("id do campo com a resposta inconsistente"),
      mensagem: z.string().describe("uma frase dizendo o que parece errado"),
    }),
  ),
});
export type RespostaModelo = z.infer<typeof respostaModeloSchema>;

export const sugestaoSchema = z.object({
  campo: z.string(),
  valor: z.unknown(),
  texto: z.string(),
  motivo: z.string(),
});
export type Sugestao = z.infer<typeof sugestaoSchema>;

export const respostaIaSchema = z.object({
  modo: z.enum(["simulado", "anthropic"]),
  sugestoes: z.array(sugestaoSchema),
  inconsistencias: z.array(z.object({ campo: z.string(), mensagem: z.string() })),
});
export type RespostaIa = z.infer<typeof respostaIaSchema>;
