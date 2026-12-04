import { describe, expect, it } from "vitest";
import { EXEMPLOS } from "@/formularios";
import { errosPorCaminho } from "@/lib/erros";
import { gerarSchemaZod } from "@/lib/gerar-schema";
import { formularioSchema } from "@/schemas/formulario";

const base = (campos: unknown[]) => ({ id: "teste", titulo: "Teste", campos });
const selecao = {
  id: "tipo",
  rotulo: "Tipo",
  tipo: "selecao",
  opcoes: [
    { valor: "a", rotulo: "A" },
    { valor: "b", rotulo: "B" },
  ],
};
const erros = (json: unknown) => {
  const r = formularioSchema.safeParse(json);
  return r.success ? {} : errosPorCaminho(r.error.issues);
};

describe("schema do JSON de formulário", () => {
  it("valida os três exemplos", () => {
    expect(EXEMPLOS.map((f) => f.id)).toEqual(["cadastro-cliente", "pesquisa-satisfacao", "solicitacao-reembolso"]);
  });

  it("cada exemplo usa os seis tipos de campo entre eles e tem campo condicional", () => {
    const tipos = new Set(EXEMPLOS.flatMap((f) => f.campos.map((c) => c.tipo)));
    expect([...tipos].sort()).toEqual(["data", "multipla", "numero", "selecao", "texto", "upload"]);
    for (const form of EXEMPLOS) expect(form.campos.some((c) => c.condicao)).toBe(true);
  });

  it("o gerador monta schema para todos os exemplos", () => {
    for (const form of EXEMPLOS) expect(() => gerarSchemaZod(form.campos)).not.toThrow();
  });

  it("preenche valores padrão", () => {
    const form = formularioSchema.parse(base([{ id: "nome", rotulo: "Nome", tipo: "texto" }]));
    expect(form.descricao).toBe("");
    expect(form.campos[0]).toMatchObject({ descricao: "", obrigatorio: false });
  });

  it("recusa tipo desconhecido, id fora do padrão e lista vazia", () => {
    expect(formularioSchema.safeParse(base([{ id: "x", rotulo: "X", tipo: "cor" }])).success).toBe(false);
    expect(erros(base([{ id: "Nome Completo", rotulo: "X", tipo: "texto" }]))).toHaveProperty("campos.0.id");
    expect(erros(base([]))).toEqual({ campos: "Inclua pelo menos um campo." });
  });

  it("recusa id repetido", () => {
    const json = base([
      { id: "nome", rotulo: "Nome", tipo: "texto" },
      { id: "nome", rotulo: "Outro", tipo: "texto" },
    ]);
    expect(erros(json)).toEqual({ "campos.1.id": 'O id "nome" já foi usado.' });
  });

  it("recusa mínimo maior que máximo", () => {
    expect(erros(base([{ id: "n", rotulo: "N", tipo: "numero", min: 10, max: 1 }]))).toEqual({
      "campos.0.max": "O mínimo é maior que o máximo.",
    });
  });

  it("recusa regex que não compila e regex longa demais", () => {
    const regex = (r: string) => base([{ id: "t", rotulo: "T", tipo: "texto", padrao: { regex: r, mensagem: "Erro." } }]);
    expect(erros(regex("[a-"))).toEqual({ "campos.0.padrao.regex": "Expressão regular inválida." });
    expect(erros(regex("a".repeat(201)))).toHaveProperty("campos.0.padrao.regex");
  });

  it("recusa seleção sem opção, valor de opção repetido e máximo acima do número de opções", () => {
    expect(erros(base([{ ...selecao, opcoes: [] }]))).toEqual({ "campos.0.opcoes": "Inclua pelo menos uma opção." });
    expect(
      erros(base([{ ...selecao, opcoes: [{ valor: "a", rotulo: "A" }, { valor: "a", rotulo: "B" }] }])),
    ).toEqual({ "campos.0.opcoes.1.valor": "Valor de opção repetido." });
    expect(erros(base([{ ...selecao, tipo: "multipla", max: 3 }]))).toEqual({
      "campos.0.max": "O máximo passa do número de opções.",
    });
  });

  it("recusa condição que aponta para campo que não existe ou que vem depois", () => {
    const mensagem = { "campos.0.condicao.campo": "A condição precisa apontar para um campo que vem antes." };
    expect(erros(base([{ id: "x", rotulo: "X", tipo: "texto", condicao: { campo: "y", operador: "preenchido" } }]))).toEqual(
      mensagem,
    );
    expect(
      erros(
        base([
          { id: "x", rotulo: "X", tipo: "texto", condicao: { campo: "tipo", operador: "igual", valor: "a" } },
          selecao,
        ]),
      ),
    ).toEqual(mensagem);
  });

  it("recusa condição que não combina com o campo de origem", () => {
    const comCondicao = (condicao: unknown) => base([selecao, { id: "x", rotulo: "X", tipo: "texto", condicao }]);
    expect(erros(comCondicao({ campo: "tipo", operador: "igual", valor: "z" }))).toEqual({
      "campos.1.condicao.valor": "O valor não é uma das opções do campo.",
    });
    expect(erros(comCondicao({ campo: "tipo", operador: "igual" }))).toEqual({
      "campos.1.condicao.valor": "Informe o valor da condição.",
    });
    expect(erros(comCondicao({ campo: "tipo", operador: "maior", valor: "3" }))).toHaveProperty("campos.1.condicao.operador");
    expect(erros(comCondicao({ campo: "tipo", operador: "contem", valor: "a" }))).toHaveProperty("campos.1.condicao.operador");
  });

  it("aceita o estado do editor: números como texto, regex e condição vazias, extensões em texto", () => {
    const form = formularioSchema.parse(
      base([
        { id: "nome", rotulo: "Nome", tipo: "texto", min: "3", max: "", padrao: { regex: "", mensagem: "" }, condicao: { campo: "", operador: "igual", valor: "" } },
        { id: "arquivo", rotulo: "Arquivo", tipo: "upload", extensoes: ".PDF, .png", tamanhoMaximoKb: "512" },
      ]),
    );
    expect(form.campos[0]).toMatchObject({ min: 3, max: undefined, padrao: undefined, condicao: undefined });
    expect(form.campos[1]).toMatchObject({ extensoes: [".pdf", ".png"], tamanhoMaximoKb: 512 });
  });

  it("descarta propriedades de outro tipo que sobram no editor", () => {
    const form = formularioSchema.parse(
      base([{ id: "nome", rotulo: "Nome", tipo: "texto", opcoes: [{ valor: "a", rotulo: "A" }], extensoes: ".pdf" }]),
    );
    expect(form.campos[0]).not.toHaveProperty("opcoes");
    expect(form.campos[0]).not.toHaveProperty("extensoes");
  });
});
