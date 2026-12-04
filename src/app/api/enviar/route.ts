import { errosPorCaminho, lerJson } from "@/lib/erros";
import { gerarSchemaZod } from "@/lib/gerar-schema";
import { extrairValores, preencher, semValores } from "@/lib/payload";
import { formularioPreenchidoSchema } from "@/schemas/formulario";

// Recebe o JSON preenchido, confere o schema do formulário e valida os valores
// com o mesmo gerador usado no navegador. Devolve o payload normalizado.
export async function POST(request: Request) {
  const leitura = await lerJson(request);
  if (!leitura.ok) return Response.json({ error: leitura.error }, { status: leitura.status });

  const estrutura = formularioPreenchidoSchema.safeParse(leitura.corpo);
  if (!estrutura.success) {
    return Response.json(
      { error: "O JSON do formulário é inválido.", erros: errosPorCaminho(estrutura.error.issues) },
      { status: 400 },
    );
  }

  const formulario = semValores(estrutura.data);
  const valores = gerarSchemaZod(formulario.campos).safeParse(extrairValores(estrutura.data));
  if (!valores.success) {
    return Response.json(
      { error: "Há campos com valores inválidos.", erros: errosPorCaminho(valores.error.issues) },
      { status: 422 },
    );
  }

  return Response.json({ recebidoEm: new Date().toISOString(), payload: preencher(formulario, valores.data) });
}
