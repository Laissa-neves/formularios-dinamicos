import type { Campo } from "@/schemas/formulario";
import type { RespostaModelo } from "@/schemas/ia";
import { vazio } from "../condicao";
import type { EntradaIa, ProvedorIa } from "./tipos";

// Provedor sem modelo: regras fixas que leem a descrição de cada campo.
// Serve para rodar o projeto e os testes sem chave e sem custo.

const EXEMPLO = /Ex\.:\s*(.+?)\s*$/;
const PEDE_PASSADO = /ocorreu|aconteceu|realizada|nascimento/i;
const PEDE_DETALHE = /descreva|detalhe|explique/i;
const NOTA = /\bnota\b/i;

const VALOR_DE_TESTE = /^(?:teste\w*|asdf\w*|qwer\w*|abc|xxx+|n\/?a|\.+|-+)$/i;
const REPETIDO = /^(.)\1{3,}$/;

const POSITIVAS = ["ótimo", "ótima", "excelente", "adorei", "gostei", "perfeito", "perfeita", "rápido", "rápida", "recomendo", "parabéns"];
const NEGATIVAS = ["péssimo", "péssima", "ruim", "horrível", "atraso", "atrasou", "demorou", "quebrado", "quebrada", "defeito", "nunca mais", "decepção"];

const normalizar = (texto: string) => texto.toLocaleLowerCase("pt-BR");
const contem = (texto: string, palavras: string[]) => palavras.some((p) => normalizar(texto).includes(p));
const palavras = (texto: string) => texto.trim().split(/\s+/).filter(Boolean).length;

// Campo com regex costuma ser dado pessoal (e-mail, documento, telefone): o "Ex." dele mostra o formato
// e não vira sugestão, pela mesma regra que o prompt do modelo real segue.
function sugerir(campo: Campo): RespostaModelo["sugestoes"][number] | null {
  if (campo.tipo === "upload" || (campo.tipo === "texto" && campo.padrao)) return null;
  const exemplo = campo.descricao.match(EXEMPLO)?.[1];
  if (!exemplo) return null;
  return { campo: campo.id, valor: exemplo, motivo: "Exemplo dado na descrição do campo." };
}

export function analisarSimulado({ campos, valores, hoje }: EntradaIa): RespostaModelo {
  const sugestoes: RespostaModelo["sugestoes"] = [];
  const inconsistencias: RespostaModelo["inconsistencias"] = [];
  const apontar = (campo: string, mensagem: string) => inconsistencias.push({ campo, mensagem });

  for (const campo of campos) {
    const valor = valores[campo.id];
    if (vazio(valor)) {
      const sugestao = sugerir(campo);
      if (sugestao) sugestoes.push(sugestao);
      continue;
    }

    if (campo.tipo === "texto" && typeof valor === "string") {
      const limpo = valor.trim();
      if (VALOR_DE_TESTE.test(limpo) || REPETIDO.test(limpo)) {
        apontar(campo.id, "Parece um valor de teste, não uma resposta de verdade.");
      } else if (PEDE_DETALHE.test(campo.descricao) && palavras(limpo) < 5) {
        apontar(campo.id, "O campo pede uma descrição, mas a resposta tem poucas palavras.");
      }
    }

    if (campo.tipo === "data" && typeof valor === "string" && PEDE_PASSADO.test(campo.descricao) && valor > hoje) {
      apontar(campo.id, "A data está no futuro, mas o campo fala de algo que já aconteceu.");
    }
  }

  // nota e texto livre contando histórias diferentes
  const campoNota = campos.find((c) => c.tipo === "numero" && NOTA.test(c.descricao) && !vazio(valores[c.id]));
  if (campoNota) {
    const nota = Number(String(valores[campoNota.id]).replace(",", "."));
    for (const campo of campos) {
      const texto = valores[campo.id];
      if (campo.tipo !== "texto" || campo.padrao || typeof texto !== "string" || vazio(texto)) continue;
      if (nota >= 9 && contem(texto, NEGATIVAS)) {
        apontar(campo.id, `O texto é negativo, mas a nota dada foi ${nota}.`);
      } else if (nota <= 4 && contem(texto, POSITIVAS) && !contem(texto, NEGATIVAS)) {
        apontar(campo.id, `O texto é positivo, mas a nota dada foi ${nota}.`);
      }
    }
  }

  return { sugestoes, inconsistencias };
}

export class ProvedorSimulado implements ProvedorIa {
  readonly nome = "simulado";

  async analisar(entrada: EntradaIa): Promise<RespostaModelo> {
    return analisarSimulado(entrada);
  }
}
