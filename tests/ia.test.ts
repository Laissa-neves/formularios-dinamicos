import type Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/ia/route";
import { buscarExemplo } from "@/formularios";
import { camposVisiveis } from "@/lib/condicao";
import { criarProvedor } from "@/lib/ia";
import { ProvedorAnthropic } from "@/lib/ia/anthropic";
import { filtrarResposta } from "@/lib/ia/filtrar";
import { montarPrompt } from "@/lib/ia/prompt";
import { analisarSimulado, ProvedorSimulado } from "@/lib/ia/simulado";
import type { EntradaIa } from "@/lib/ia/tipos";
import { preencher } from "@/lib/payload";
import type { Formulario } from "@/schemas/formulario";

const pesquisa = buscarExemplo("pesquisa-satisfacao")!;
const reembolso = buscarExemplo("solicitacao-reembolso")!;
const cadastro = buscarExemplo("cadastro-cliente")!;
const HOJE = "2026-12-04";

function entrada(form: Formulario, valores: Record<string, unknown>): EntradaIa {
  const visiveis = camposVisiveis(form.campos, valores);
  return {
    titulo: form.titulo,
    descricao: form.descricao,
    campos: form.campos.filter((c) => visiveis.has(c.id)),
    valores,
    hoje: HOJE,
  };
}

describe("criarProvedor", () => {
  it("usa o modo simulado sem chave", () => {
    expect(criarProvedor({}).nome).toBe("simulado");
  });

  it("usa a Anthropic com chave e volta ao simulado com LLM_PROVIDER=simulado", () => {
    expect(criarProvedor({ ANTHROPIC_API_KEY: "chave-de-teste" }).nome).toBe("anthropic");
    expect(criarProvedor({ ANTHROPIC_API_KEY: "chave-de-teste", LLM_PROVIDER: "simulado" }).nome).toBe("simulado");
  });
});

describe("modo simulado", () => {
  it("sugere o exemplo da descrição para campo vazio", () => {
    const { sugestoes } = analisarSimulado(entrada(reembolso, { categoria: "outro", viagem: "sim" }));
    expect(sugestoes).toEqual(
      expect.arrayContaining([
        { campo: "categoria_outro", valor: "Material para treinamento", motivo: "Exemplo dado na descrição do campo." },
        { campo: "valor", valor: "89.90", motivo: "Exemplo dado na descrição do campo." },
        { campo: "destino", valor: "Curitiba/PR", motivo: "Exemplo dado na descrição do campo." },
      ]),
    );
  });

  it("não transforma em sugestão o exemplo de campo com regex, como e-mail e celular", () => {
    const { sugestoes } = analisarSimulado(entrada(cadastro, { tipo_pessoa: "pf", origem: "outro" }));
    expect(sugestoes.map((s) => s.campo)).toEqual(["origem_outro"]);
  });

  it("não sugere para campo já preenchido nem para campo oculto", () => {
    const { sugestoes } = analisarSimulado(entrada(reembolso, { categoria: "transporte", viagem: "nao", valor: "10" }));
    expect(sugestoes).toEqual([]);
  });

  it("aponta valor de teste em campo de texto", () => {
    const { inconsistencias } = analisarSimulado(entrada(reembolso, { matricula: "AB1234", justificativa: "aaaaaaa" }));
    expect(inconsistencias).toEqual([{ campo: "justificativa", mensagem: "Parece um valor de teste, não uma resposta de verdade." }]);
  });

  it("aponta resposta curta em campo que pede descrição", () => {
    const { inconsistencias } = analisarSimulado(entrada(reembolso, { justificativa: "Uber para o cliente" }));
    expect(inconsistencias).toEqual([
      { campo: "justificativa", mensagem: "O campo pede uma descrição, mas a resposta tem poucas palavras." },
    ]);
  });

  it("aponta data no futuro em campo de algo que já aconteceu", () => {
    const futuro = analisarSimulado(entrada(reembolso, { data_despesa: "2026-12-20" }));
    expect(futuro.inconsistencias).toEqual([
      { campo: "data_despesa", mensagem: "A data está no futuro, mas o campo fala de algo que já aconteceu." },
    ]);
    expect(analisarSimulado(entrada(reembolso, { data_despesa: HOJE })).inconsistencias).toEqual([]);
  });

  it("aponta nota alta com comentário negativo e nota baixa com comentário positivo", () => {
    const alta = analisarSimulado(entrada(pesquisa, { nota: "10", comentario: "Produto chegou quebrado, péssimo." }));
    expect(alta.inconsistencias).toEqual([{ campo: "comentario", mensagem: "O texto é negativo, mas a nota dada foi 10." }]);

    const baixa = analisarSimulado(
      entrada(pesquisa, {
        nota: "2",
        melhorar: "Nada, o atendimento foi excelente do começo ao fim.",
        comentario: "Adorei a compra.",
      }),
    );
    expect(baixa.inconsistencias.map((i) => i.campo)).toEqual(["melhorar", "comentario"]);
  });

  it("não aponta nada quando nota e comentário combinam", async () => {
    const resposta = await new ProvedorSimulado().analisar(
      entrada(pesquisa, { data_compra: "2026-11-10", nota: "9", comentario: "Entrega rápida, recomendo." }),
    );
    expect(resposta.inconsistencias).toEqual([]);
  });
});

describe("filtro da resposta", () => {
  const { campos } = entrada(pesquisa, { nota: "5", aspectos: [] });

  it("descarta sugestão para campo inexistente, preenchido, de upload ou com valor que a validação recusa", () => {
    const filtrado = filtrarResposta(
      "anthropic",
      {
        sugestoes: [
          { campo: "inventado", valor: "x", motivo: "m" },
          { campo: "nota", valor: "8", motivo: "já preenchido" },
          { campo: "data_compra", valor: "ontem", motivo: "formato errado" },
          { campo: "canal", valor: "telefone", motivo: "opção que não existe" },
          { campo: "canal", valor: "site", motivo: "ok" },
          { campo: "canal", valor: "app", motivo: "repetido" },
          { campo: "aspectos", valor: "prazo, preco", motivo: "ok" },
          { campo: "melhorar", valor: "Entrega mais rápida e aviso de atraso por e-mail.", motivo: "ok" },
        ],
        inconsistencias: [
          { campo: "nota", mensagem: " Nota baixa sem motivo. " },
          { campo: "nota", mensagem: "Nota baixa sem motivo." },
          { campo: "comentario", mensagem: "campo vazio não tem inconsistência" },
          { campo: "inventado", mensagem: "x" },
        ],
      },
      campos,
      { nota: "5", aspectos: [] },
    );
    expect(filtrado).toEqual({
      modo: "anthropic",
      sugestoes: [
        { campo: "canal", valor: "site", texto: "site", motivo: "ok" },
        { campo: "aspectos", valor: ["prazo", "preco"], texto: "prazo, preco", motivo: "ok" },
        {
          campo: "melhorar",
          valor: "Entrega mais rápida e aviso de atraso por e-mail.",
          texto: "Entrega mais rápida e aviso de atraso por e-mail.",
          motivo: "ok",
        },
      ],
      inconsistencias: [{ campo: "nota", mensagem: "Nota baixa sem motivo." }],
    });
  });

  it("descarta múltipla escolha acima do máximo", () => {
    const filtrado = filtrarResposta(
      "anthropic",
      { sugestoes: [{ campo: "aspectos", valor: "prazo, preco, atendimento", motivo: "m" }], inconsistencias: [] },
      campos,
      {},
    );
    expect(filtrado.sugestoes).toEqual([]);
  });
});

describe("provedor Anthropic", () => {
  it("manda a descrição dos campos visíveis e devolve a saída estruturada", async () => {
    const parse = vi.fn().mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: { sugestoes: [], inconsistencias: [{ campo: "comentario", mensagem: "Contradiz a nota." }] },
    });
    const cliente = { beta: { messages: { parse } } } as unknown as Anthropic;
    const provedor = new ProvedorAnthropic("claude-opus-5-5", cliente);

    const resposta = await provedor.analisar(entrada(pesquisa, { nota: "10", comentario: "Horrível" }));
    expect(resposta.inconsistencias).toEqual([{ campo: "comentario", mensagem: "Contradiz a nota." }]);

    const [params] = parse.mock.calls[0];
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.output_config.effort).toBe("low");
    expect(params.output_config.format).toBeDefined();
    expect(params.fallbacks).toBe("default");
    const prompt: string = params.messages[0].content;
    expect(prompt).toContain("descricao: Nota geral da experiência, de 0 a 10, em que 10 é excelente.");
    expect(prompt).toContain("resposta: Horrível");
    // nota 10 esconde o campo "melhorar", que não vai para o modelo
    expect(prompt).not.toContain('id="melhorar"');
  });

  it("transforma recusa e resposta cortada em erro", async () => {
    for (const stop_reason of ["refusal", "max_tokens"]) {
      const parse = vi.fn().mockResolvedValue({ stop_reason, parsed_output: null });
      const provedor = new ProvedorAnthropic("claude-opus-5-5", { beta: { messages: { parse } } } as unknown as Anthropic);
      await expect(provedor.analisar(entrada(pesquisa, {}))).rejects.toThrow();
    }
  });

  it("o prompt descreve as regras de cada tipo", () => {
    const prompt = montarPrompt(entrada(cadastro, { tipo_pessoa: "pj" }));
    expect(prompt).toContain("precisa casar com a expressão");
    expect(prompt).toContain("opções: pf (Pessoa física), pj (Pessoa jurídica)");
    expect(prompt).toContain("arquivo; não sugira valor");
    expect(prompt).toContain(`hoje: `);
  });
});

describe("POST /api/ia", () => {
  afterEach(() => vi.unstubAllEnvs());

  const postar = (corpo: unknown) =>
    POST(new Request("http://localhost/api/ia", { method: "POST", body: JSON.stringify(corpo) }));

  it("responde no modo simulado sem chave", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const resposta = await postar(preencher(pesquisa, { nota: "10", comentario: "Atrasou e veio com defeito." }));
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json();
    expect(corpo.modo).toBe("simulado");
    expect(corpo.inconsistencias).toEqual([{ campo: "comentario", mensagem: "O texto é negativo, mas a nota dada foi 10." }]);
  });

  it("não sugere para campo oculto", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const semViagem = await (await postar(preencher(reembolso, { viagem: "nao" }))).json();
    expect(semViagem.sugestoes.map((s: { campo: string }) => s.campo)).not.toContain("destino");
    const comViagem = await (await postar(preencher(reembolso, { viagem: "sim" }))).json();
    expect(comViagem.sugestoes.map((s: { campo: string }) => s.campo)).toContain("destino");
  });

  it("devolve 400 para JSON de formulário inválido", async () => {
    const resposta = await postar({ id: "x", titulo: "X", campos: [] });
    expect(resposta.status).toBe(400);
  });
});
