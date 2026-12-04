import type { Campo } from "@/schemas/formulario";
import type { RespostaIa, RespostaModelo, Sugestao } from "@/schemas/ia";
import { vazio, type Valores } from "../condicao";
import { schemaDoCampo } from "../gerar-schema";

function converter(campo: Campo, texto: string): unknown {
  if (campo.tipo === "multipla") return texto.split(",").map((v) => v.trim()).filter(Boolean);
  return texto;
}

// A resposta da IA passa pelas mesmas regras do formulário antes de chegar na tela:
// só campo visível, sugestão só para campo vazio e só valor que a validação aceita.
export function filtrarResposta(
  modo: RespostaIa["modo"],
  resposta: RespostaModelo,
  campos: Campo[],
  valores: Valores,
): RespostaIa {
  const porId = new Map(campos.map((campo) => [campo.id, campo]));
  const sugestoes: Sugestao[] = [];
  const sugeridos = new Set<string>();

  for (const item of resposta.sugestoes) {
    const campo = porId.get(item.campo);
    if (!campo || campo.tipo === "upload" || sugeridos.has(campo.id) || !vazio(valores[campo.id])) continue;
    const validado = schemaDoCampo({ ...campo, obrigatorio: true }).safeParse(converter(campo, item.valor));
    if (!validado.success) continue;
    sugeridos.add(campo.id);
    // o valor vai como o formulário guarda (número como texto), pronto para setValue
    const valor = campo.tipo === "multipla" ? validado.data : String(validado.data);
    sugestoes.push({ campo: campo.id, valor, texto: item.valor.trim(), motivo: item.motivo.trim().slice(0, 300) });
  }

  const vistas = new Set<string>();
  const inconsistencias = resposta.inconsistencias
    .filter((item) => porId.has(item.campo) && !vazio(valores[item.campo]))
    .map((item) => ({ campo: item.campo, mensagem: item.mensagem.trim().slice(0, 300) }))
    .filter((item) => {
      const chave = `${item.campo}|${item.mensagem}`;
      if (vistas.has(chave) || !item.mensagem) return false;
      vistas.add(chave);
      return true;
    });

  return { modo, sugestoes, inconsistencias };
}
