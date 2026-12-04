import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { respostaModeloSchema, type RespostaModelo } from "@/schemas/ia";
import { montarPrompt, SISTEMA } from "./prompt";
import type { EntradaIa, ProvedorIa } from "./tipos";

// Roda só no servidor: o SDK lê ANTHROPIC_API_KEY do ambiente e a chave nunca vai para o navegador.
export class ProvedorAnthropic implements ProvedorIa {
  readonly nome = "anthropic";
  private cliente: Anthropic;

  constructor(
    private modelo: string,
    cliente?: Anthropic,
  ) {
    this.cliente = cliente ?? new Anthropic();
  }

  async analisar(entrada: EntradaIa): Promise<RespostaModelo> {
    const resposta = await this.cliente.beta.messages.parse({
      model: this.modelo,
      // o raciocínio do modelo também conta neste limite; folga evita resposta cortada
      max_tokens: 16000,
      system: SISTEMA,
      messages: [{ role: "user", content: montarPrompt(entrada) }],
      // saída estruturada: a resposta já vem validada pelo mesmo schema Zod
      output_config: { effort: "low", format: betaZodOutputFormat(respostaModeloSchema) },
      // se o modelo recusar, a própria API tenta de novo com o modelo de reserva
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });

    if (resposta.stop_reason === "refusal") throw new Error("o modelo recusou a análise");
    if (resposta.stop_reason === "max_tokens") throw new Error("a resposta foi cortada pelo limite de tokens");
    if (!resposta.parsed_output) throw new Error("o modelo não devolveu o formato esperado");
    return resposta.parsed_output;
  }
}
