import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/enviar/route";
import { buscarExemplo } from "@/formularios";
import { preencher } from "@/lib/payload";

const reembolso = buscarExemplo("solicitacao-reembolso")!;

const validos = {
  matricula: "AB1234",
  categoria: "transporte",
  categoria_outro: "",
  data_despesa: "2026-11-20",
  valor: "89,90",
  viagem: "nao",
  destino: "",
  justificativa: "Táxi da estação até o cliente para a reunião de implantação.",
  comprovante: { nome: "recibo.pdf", tamanho: 52_000, tipo: "application/pdf" },
};

const postar = (corpo: unknown) =>
  POST(
    new Request("http://localhost/api/enviar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
    }),
  );

describe("POST /api/enviar", () => {
  it("devolve o mesmo JSON com os valores normalizados", async () => {
    const resposta = await postar(preencher(reembolso, validos));
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json();
    expect(corpo.recebidoEm).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(corpo.payload.id).toBe("solicitacao-reembolso");
    expect(corpo.payload.campos.map((c: { id: string }) => c.id)).toEqual(reembolso.campos.map((c) => c.id));
    const valor = (id: string) => corpo.payload.campos.find((c: { id: string }) => c.id === id).valor;
    expect(valor("valor")).toBe(89.9);
    expect(valor("comprovante")).toEqual(validos.comprovante);
    // campos condicionais ocultos voltam com null
    expect(valor("categoria_outro")).toBeNull();
    expect(valor("destino")).toBeNull();
  });

  it("ignora o valor de campo oculto, mesmo inválido", async () => {
    const resposta = await postar(preencher(reembolso, { ...validos, destino: "x" }));
    expect(resposta.status).toBe(200);
  });

  it("valida o campo condicional quando ele aparece", async () => {
    const resposta = await postar(preencher(reembolso, { ...validos, viagem: "sim" }));
    expect(resposta.status).toBe(422);
    expect(await resposta.json()).toEqual({
      error: "Há campos com valores inválidos.",
      erros: { destino: "Campo obrigatório." },
    });
  });

  it("devolve 422 com a mensagem de cada campo inválido", async () => {
    const resposta = await postar(
      preencher(reembolso, { ...validos, matricula: "ab12", valor: "9000", justificativa: "curta" }),
    );
    expect(resposta.status).toBe(422);
    const { erros } = await resposta.json();
    expect(erros).toEqual({
      matricula: "Use duas letras maiúsculas e quatro números, como AB1234.",
      valor: "O máximo é 5000.",
      justificativa: "Use pelo menos 20 caracteres.",
    });
  });

  it("não confia na validação do navegador: arquivo com extensão errada volta 422", async () => {
    const resposta = await postar(
      preencher(reembolso, { ...validos, comprovante: { nome: "script.exe", tamanho: 10, tipo: "" } }),
    );
    expect(resposta.status).toBe(422);
    expect((await resposta.json()).erros).toEqual({ comprovante: "Envie um arquivo .pdf, .jpg, .png." });
  });

  it("devolve 400 quando o JSON do formulário é inválido", async () => {
    const quebrado = preencher(reembolso, validos);
    quebrado.campos[1] = { ...quebrado.campos[1], id: quebrado.campos[0].id };
    const resposta = await postar(quebrado);
    expect(resposta.status).toBe(400);
    expect((await resposta.json()).erros).toMatchObject({ "campos.1.id": 'O id "matricula" já foi usado.' });
  });

  it("devolve 400 para corpo que não é JSON e 413 para corpo grande demais", async () => {
    expect((await postar("{nao é json")).status).toBe(400);
    expect((await postar({ ...reembolso, descricao: "a".repeat(200_001) })).status).toBe(413);
  });
});
