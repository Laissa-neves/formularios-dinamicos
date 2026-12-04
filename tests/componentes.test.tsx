// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Editor } from "@/components/editor";
import { FormularioDinamico } from "@/components/formulario-dinamico";
import { buscarExemplo } from "@/formularios";
import { FORMULARIO_VAZIO } from "@/lib/editor";

function renderizar(ui: React.ReactElement) {
  const cliente = new QueryClient({ defaultOptions: { mutations: { retry: 0 } } });
  return render(<QueryClientProvider client={cliente}>{ui}</QueryClientProvider>);
}

function respostaJson(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => vi.unstubAllGlobals());

describe("FormularioDinamico", () => {
  const cadastro = buscarExemplo("cadastro-cliente")!;

  it("mostra o campo condicional conforme a resposta", async () => {
    const usuario = userEvent.setup();
    renderizar(<FormularioDinamico formulario={cadastro} />);

    expect(screen.queryByLabelText(/CNPJ/)).not.toBeInTheDocument();
    await usuario.selectOptions(screen.getByLabelText(/Tipo de cliente/), "pj");
    expect(screen.getByLabelText(/CNPJ/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^CPF/)).not.toBeInTheDocument();

    await usuario.selectOptions(screen.getByLabelText(/Tipo de cliente/), "pf");
    expect(screen.queryByLabelText(/CNPJ/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^CPF/)).toBeInTheDocument();
  });

  it("valida no navegador antes de enviar", async () => {
    const usuario = userEvent.setup();
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    renderizar(<FormularioDinamico formulario={cadastro} />);

    await usuario.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("4 campos precisam de ajuste.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Nome completo/)).toHaveAttribute("aria-invalid", "true");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("envia o JSON preenchido e mostra o payload devolvido", async () => {
    const usuario = userEvent.setup();
    const pesquisa = buscarExemplo("pesquisa-satisfacao")!;
    const fetch = vi.fn(async (_url: string, init: RequestInit) =>
      respostaJson({ recebidoEm: "2026-12-04T12:00:00.000Z", payload: JSON.parse(String(init.body)) }),
    );
    vi.stubGlobal("fetch", fetch);
    renderizar(<FormularioDinamico formulario={pesquisa} />);

    await usuario.type(screen.getByLabelText(/Data da compra/), "2026-11-10");
    await usuario.selectOptions(screen.getByLabelText(/Onde comprou/), "site");
    await usuario.type(screen.getByLabelText(/Nota de 0 a 10/), "9");
    await usuario.click(screen.getByLabelText("Atendimento"));
    await usuario.selectOptions(screen.getByLabelText(/Podemos falar/), "nao");
    await usuario.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("Recebido e validado de novo no servidor.")).toBeInTheDocument();
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("/api/enviar");
    const enviado = JSON.parse(String(init.body));
    const valor = (id: string) => enviado.campos.find((c: { id: string }) => c.id === id).valor;
    expect(valor("nota")).toBe(9);
    expect(valor("aspectos")).toEqual(["atendimento"]);
    // nota 9 esconde "melhorar", que vai com null
    expect(valor("melhorar")).toBeNull();
  });

  it("aplica a sugestão da IA no campo", async () => {
    const usuario = userEvent.setup();
    const reembolso = buscarExemplo("solicitacao-reembolso")!;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        respostaJson({
          modo: "simulado",
          sugestoes: [{ campo: "matricula", valor: "AB1234", texto: "AB1234", motivo: "Exemplo dado na descrição do campo." }],
          inconsistencias: [{ campo: "justificativa", mensagem: "Parece um valor de teste." }],
        }),
      ),
    );
    renderizar(<FormularioDinamico formulario={reembolso} />);

    await usuario.type(screen.getByLabelText(/Justificativa/), "teste");
    await usuario.click(screen.getByRole("button", { name: "Revisar com IA" }));
    expect(await screen.findByText("IA: Parece um valor de teste.")).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(screen.getByLabelText(/Matrícula/)).toHaveValue("AB1234");
    expect(screen.queryByRole("button", { name: "Aplicar" })).not.toBeInTheDocument();
  });

  it("mostra no campo o erro que o servidor devolveu", async () => {
    const usuario = userEvent.setup();
    const simples = { id: "simples", titulo: "Simples", descricao: "", campos: [{ id: "nome", rotulo: "Nome", tipo: "texto" as const, descricao: "", obrigatorio: true }] };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respostaJson({ error: "Há campos com valores inválidos.", erros: { nome: "Nome já cadastrado." } }, 422)),
    );
    renderizar(<FormularioDinamico formulario={simples} />);

    await usuario.type(screen.getByLabelText(/Nome/), "Ana");
    await usuario.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Nome já cadastrado.")).toBeInTheDocument();
  });
});

describe("Editor", () => {
  it("adiciona campo e a pré-visualização acompanha", async () => {
    const usuario = userEvent.setup();
    renderizar(<Editor inicial={FORMULARIO_VAZIO} />);
    const previa = () => screen.getByRole("form", { name: "Novo formulário" });

    await usuario.selectOptions(screen.getByLabelText("Tipo do novo campo"), "selecao");
    await usuario.click(screen.getByRole("button", { name: "Adicionar campo" }));
    expect(within(previa()).getByLabelText("Campo 2")).toBeInTheDocument();

    const rotulo = screen.getByLabelText("Rótulo", { selector: "#editor-campos\\.1\\.rotulo" });
    await usuario.clear(rotulo);
    await usuario.type(rotulo, "Estado civil");
    expect(within(previa()).getByLabelText("Estado civil")).toBeInTheDocument();
    expect(within(previa()).getByRole("option", { name: "Opção 1" })).toBeInTheDocument();
  });

  it("reordena campos e avisa quando a condição fica apontando para baixo", async () => {
    const usuario = userEvent.setup();
    renderizar(<Editor inicial={buscarExemplo("solicitacao-reembolso")!} />);

    // "Qual despesa" (3) depende de "Categoria" (2); subir o 3 quebra a condição
    await usuario.click(screen.getByRole("button", { name: "Subir campo 3" }));
    expect(await screen.findByText(/O schema tem problemas/)).toBeInTheDocument();
    expect(screen.getAllByText("A condição precisa apontar para um campo que vem antes.").length).toBeGreaterThan(0);

    await usuario.click(screen.getByRole("button", { name: "Descer campo 2" }));
    expect(screen.queryByText(/O schema tem problemas/)).not.toBeInTheDocument();
  });

  it("mostra o erro de validação do schema no próprio campo do editor", async () => {
    const usuario = userEvent.setup();
    renderizar(<Editor inicial={FORMULARIO_VAZIO} />);

    const id = screen.getByLabelText("Id (chave no payload)");
    await usuario.clear(id);
    await usuario.type(id, "Nome Completo");
    expect(await screen.findAllByText("Use letras minúsculas, números e _ (começando por letra).")).not.toHaveLength(0);
  });
});
