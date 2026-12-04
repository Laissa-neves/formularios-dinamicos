import { camposVisiveis } from "@/lib/condicao";
import { errosPorCaminho, lerJson } from "@/lib/erros";
import { criarProvedor } from "@/lib/ia";
import { filtrarResposta } from "@/lib/ia/filtrar";
import { extrairValores, semValores } from "@/lib/payload";
import { formularioPreenchidoSchema } from "@/schemas/formulario";

// Recebe o mesmo JSON preenchido do envio e devolve sugestões e inconsistências.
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
  const valores = extrairValores(estrutura.data);
  const visiveis = camposVisiveis(formulario.campos, valores);
  const campos = formulario.campos.filter((campo) => visiveis.has(campo.id));

  const provedor = criarProvedor();
  try {
    const resposta = await provedor.analisar({
      titulo: formulario.titulo,
      descricao: formulario.descricao,
      campos,
      valores,
      hoje: new Date().toISOString().slice(0, 10),
    });
    return Response.json(filtrarResposta(provedor.nome, resposta, campos, valores));
  } catch (erro) {
    console.error("falha na análise da IA", erro);
    return Response.json({ error: "A IA não conseguiu analisar o formulário agora." }, { status: 502 });
  }
}
