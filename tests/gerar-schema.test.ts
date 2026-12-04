import { describe, expect, it } from "vitest";
import { camposVisiveis } from "@/lib/condicao";
import { gerarSchemaZod, schemaDoCampo } from "@/lib/gerar-schema";
import { campoSchema, formularioSchema, type Campo } from "@/schemas/formulario";

const campo = (json: Record<string, unknown>): Campo => campoSchema.parse({ id: "x", rotulo: "X", ...json });
const erros = (c: Campo, valor: unknown) => {
  const r = schemaDoCampo(c).safeParse(valor);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};
const valido = (c: Campo, valor: unknown) => schemaDoCampo(c).safeParse(valor).success;

describe("texto", () => {
  it("aceita texto e tira espaços das pontas", () => {
    expect(schemaDoCampo(campo({ tipo: "texto" })).parse("  Ana  ")).toBe("Ana");
  });

  it("aplica mínimo e máximo de caracteres", () => {
    const c = campo({ tipo: "texto", min: 3, max: 5 });
    expect(erros(c, "ab")).toEqual(["Use pelo menos 3 caracteres."]);
    expect(erros(c, "abcdef")).toEqual(["Use no máximo 5 caracteres."]);
    expect(valido(c, "abc")).toBe(true);
    expect(valido(c, "abcde")).toBe(true);
  });

  it("usa a mensagem do regex e exige que ele case com o valor inteiro", () => {
    const c = campo({ tipo: "texto", padrao: { regex: "[A-Z]{2}\\d{4}", mensagem: "Matrícula inválida." } });
    expect(valido(c, "AB1234")).toBe(true);
    expect(erros(c, "xAB1234")).toEqual(["Matrícula inválida."]);
    expect(erros(c, "AB12345")).toEqual(["Matrícula inválida."]);
  });

  it("aceita regex com classes Unicode", () => {
    const c = campo({ tipo: "texto", padrao: { regex: "\\p{L}+(?: \\p{L}+)+", mensagem: "Nome e sobrenome." } });
    expect(valido(c, "João Conceição")).toBe(true);
    expect(valido(c, "João")).toBe(false);
  });

  it("tem um teto de tamanho mesmo sem máximo configurado", () => {
    expect(valido(campo({ tipo: "texto" }), "a".repeat(5001))).toBe(false);
  });
});

describe("número", () => {
  const c = campo({ tipo: "numero", min: 0, max: 10 });

  it("converte o texto do input, com ponto ou vírgula", () => {
    expect(schemaDoCampo(c).parse("7")).toBe(7);
    expect(schemaDoCampo(c).parse("7,5")).toBe(7.5);
    expect(schemaDoCampo(c).parse(3)).toBe(3);
  });

  it("aplica mínimo e máximo", () => {
    expect(erros(c, "-1")).toEqual(["O mínimo é 0."]);
    expect(erros(c, "11")).toEqual(["O máximo é 10."]);
    expect(valido(c, "0")).toBe(true);
    expect(valido(c, "10")).toBe(true);
  });

  it("recusa texto que não é número", () => {
    expect(erros(c, "dez")).toEqual(["Informe um número."]);
  });
});

describe("data", () => {
  const c = campo({ tipo: "data", min: "2026-01-01", max: "2026-12-31" });

  it("aceita data real dentro do intervalo", () => {
    expect(schemaDoCampo(c).parse("2026-06-15")).toBe("2026-06-15");
  });

  it("recusa data fora do intervalo com a data formatada na mensagem", () => {
    expect(erros(c, "2025-12-31")).toEqual(["A data não pode ser antes de 01/01/2026."]);
    expect(erros(c, "2027-01-01")).toEqual(["A data não pode ser depois de 31/12/2026."]);
  });

  it("recusa data que não existe ou fora do formato", () => {
    expect(valido(c, "2026-02-30")).toBe(false);
    expect(valido(c, "15/06/2026")).toBe(false);
  });
});

describe("seleção", () => {
  const c = campo({ tipo: "selecao", opcoes: [{ valor: "pf", rotulo: "PF" }, { valor: "pj", rotulo: "PJ" }] });

  it("aceita só os valores das opções", () => {
    expect(valido(c, "pf")).toBe(true);
    expect(erros(c, "pz")).toEqual(["Escolha uma das opções."]);
  });
});

describe("múltipla escolha", () => {
  const c = campo({
    tipo: "multipla",
    min: 1,
    max: 2,
    opcoes: [
      { valor: "a", rotulo: "A" },
      { valor: "b", rotulo: "B" },
      { valor: "c", rotulo: "C" },
    ],
  });

  it("aplica mínimo e máximo de opções marcadas", () => {
    expect(valido(c, ["a"])).toBe(true);
    expect(valido(c, ["a", "b"])).toBe(true);
    expect(erros(c, ["a", "b", "c"])).toEqual(["Marque no máximo 2 opções."]);
  });

  it("o mínimo vale quando o campo é obrigatório e vazio é tratado como não respondido", () => {
    const obrigatorio = campo({ ...c, obrigatorio: true });
    expect(erros(obrigatorio, [])).toEqual(["Campo obrigatório."]);
    const minimoDois = campo({ ...c, min: 2 });
    expect(erros(minimoDois, ["a"])).toEqual(["Marque pelo menos 2 opções."]);
  });

  it("recusa opção que não existe e opção repetida", () => {
    expect(valido(c, ["z"])).toBe(false);
    expect(erros(c, ["a", "a"])).toEqual(["Opção repetida."]);
  });
});

describe("upload", () => {
  const c = campo({ tipo: "upload", extensoes: [".pdf", ".png"], tamanhoMaximoKb: 100 });

  it("aceita os metadados do arquivo com extensão e tamanho permitidos", () => {
    expect(valido(c, { nome: "nota.PDF", tamanho: 1024, tipo: "application/pdf" })).toBe(true);
  });

  it("recusa extensão fora da lista e arquivo grande demais", () => {
    expect(erros(c, { nome: "nota.exe", tamanho: 10, tipo: "" })).toEqual(["Envie um arquivo .pdf, .png."]);
    expect(erros(c, { nome: "nota.pdf", tamanho: 100 * 1024 + 1, tipo: "" })).toEqual(["O arquivo passa de 100 KB."]);
  });

  it("recusa valor que não é arquivo", () => {
    expect(valido(c, "nota.pdf")).toBe(false);
  });
});

describe("obrigatório", () => {
  it.each([
    ["texto", { tipo: "texto" }, "   "],
    ["número", { tipo: "numero" }, ""],
    ["data", { tipo: "data" }, ""],
    ["seleção", { tipo: "selecao", opcoes: [{ valor: "a", rotulo: "A" }] }, ""],
    ["múltipla", { tipo: "multipla", opcoes: [{ valor: "a", rotulo: "A" }] }, []],
    ["upload", { tipo: "upload" }, null],
  ])("%s vazio dá uma mensagem só", (_, json, vazio) => {
    expect(erros(campo({ ...json, obrigatorio: true }), vazio)).toEqual(["Campo obrigatório."]);
  });

  it("campo opcional vazio passa e não entra no resultado", () => {
    const schema = gerarSchemaZod([campo({ id: "apelido", tipo: "texto", min: 3 })]);
    expect(schema.parse({ apelido: "" })).toEqual({});
  });

  it("campo opcional preenchido ainda segue as regras", () => {
    expect(erros(campo({ tipo: "texto", min: 3 }), "ab")).toEqual(["Use pelo menos 3 caracteres."]);
  });
});

describe("formulário com campo condicional", () => {
  const form = formularioSchema.parse({
    id: "teste",
    titulo: "Teste",
    campos: [
      {
        id: "tipo",
        rotulo: "Tipo",
        tipo: "selecao",
        obrigatorio: true,
        opcoes: [
          { valor: "pf", rotulo: "PF" },
          { valor: "pj", rotulo: "PJ" },
        ],
      },
      {
        id: "cnpj",
        rotulo: "CNPJ",
        tipo: "texto",
        obrigatorio: true,
        padrao: { regex: "\\d{14}", mensagem: "CNPJ com 14 números." },
        condicao: { campo: "tipo", operador: "igual", valor: "pj" },
      },
      {
        id: "filiais",
        rotulo: "Filiais",
        tipo: "numero",
        obrigatorio: true,
        min: 0,
        condicao: { campo: "cnpj", operador: "preenchido" },
      },
      { id: "nota", rotulo: "Nota", tipo: "numero", min: 0, max: 10 },
      {
        id: "motivo",
        rotulo: "Motivo",
        tipo: "texto",
        obrigatorio: true,
        condicao: { campo: "nota", operador: "menor", valor: "7" },
      },
    ],
  });
  const schema = gerarSchemaZod(form.campos);
  const caminhos = (valores: Record<string, unknown>) => {
    const r = schema.safeParse(valores);
    return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
  };

  it("não valida o campo oculto, mesmo obrigatório e com valor inválido", () => {
    const r = schema.safeParse({ tipo: "pf", cnpj: "abc", filiais: "", nota: "", motivo: "" });
    expect(r.success).toBe(true);
  });

  it("tira o campo oculto do resultado", () => {
    expect(schema.parse({ tipo: "pf", cnpj: "12345678000199", filiais: "3" })).toEqual({ tipo: "pf" });
  });

  it("valida o campo quando a condição fica verdadeira", () => {
    expect(caminhos({ tipo: "pj", cnpj: "" })).toEqual(["cnpj"]);
    // cnpj preenchido, mesmo inválido, já mostra filiais
    expect(caminhos({ tipo: "pj", cnpj: "123", filiais: "1" })).toEqual(["cnpj"]);
  });

  it("segue a cadeia: filiais depende de cnpj, que depende de tipo", () => {
    expect(caminhos({ tipo: "pj", cnpj: "12345678000199", filiais: "" })).toEqual(["filiais"]);
    expect(schema.parse({ tipo: "pj", cnpj: "12345678000199", filiais: "2" })).toEqual({
      tipo: "pj",
      cnpj: "12345678000199",
      filiais: 2,
    });
    // com tipo pf, cnpj some e leva filiais junto, mesmo com cnpj preenchido no estado
    expect(caminhos({ tipo: "pf", cnpj: "12345678000199", filiais: "" })).toEqual([]);
  });

  it("compara número digitado com maior e menor", () => {
    expect(caminhos({ tipo: "pf", nota: "6" })).toEqual(["motivo"]);
    expect(caminhos({ tipo: "pf", nota: "7" })).toEqual([]);
    expect(caminhos({ tipo: "pf", nota: "" })).toEqual([]);
  });

  it("calcula os campos visíveis a partir dos valores crus", () => {
    expect([...camposVisiveis(form.campos, { tipo: "pj", cnpj: "1", nota: "3" })]).toEqual([
      "tipo",
      "cnpj",
      "filiais",
      "nota",
      "motivo",
    ]);
    expect([...camposVisiveis(form.campos, {})]).toEqual(["tipo", "nota"]);
  });

  it("operadores diferente e contem", () => {
    const campos = formularioSchema.parse({
      id: "ops",
      titulo: "Ops",
      campos: [
        { id: "canal", rotulo: "Canal", tipo: "selecao", opcoes: [{ valor: "loja", rotulo: "Loja" }, { valor: "site", rotulo: "Site" }] },
        { id: "entrega", rotulo: "Entrega", tipo: "texto", condicao: { campo: "canal", operador: "diferente", valor: "loja" } },
        { id: "itens", rotulo: "Itens", tipo: "multipla", opcoes: [{ valor: "a", rotulo: "A" }, { valor: "b", rotulo: "B" }] },
        { id: "sobre_b", rotulo: "Sobre B", tipo: "texto", condicao: { campo: "itens", operador: "contem", valor: "b" } },
      ],
    }).campos;
    expect([...camposVisiveis(campos, { canal: "site", itens: ["b"] })]).toEqual(["canal", "entrega", "itens", "sobre_b"]);
    expect([...camposVisiveis(campos, { canal: "loja", itens: ["a"] })]).toEqual(["canal", "itens"]);
    // sem resposta, "diferente" não mostra o campo
    expect([...camposVisiveis(campos, { canal: "" })]).toEqual(["canal", "itens"]);
  });

  it("recusa corpo que não é objeto", () => {
    expect(schema.safeParse(["tipo"]).success).toBe(false);
  });
});
