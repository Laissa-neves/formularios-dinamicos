import type { Campo, Formulario, Opcao, TipoCampo } from "@/schemas/formulario";
import { OPERADORES } from "@/schemas/formulario";

// Estado do editor visual: todo campo tem todas as propriedades, guardadas como texto.
// Trocar o tipo não perde o que já foi digitado, e o formularioSchema converte e descarta o que sobra.
export interface CampoEditor {
  id: string;
  rotulo: string;
  descricao: string;
  tipo: TipoCampo;
  obrigatorio: boolean;
  min: string;
  max: string;
  padrao: { regex: string; mensagem: string };
  opcoes: Opcao[];
  extensoes: string;
  tamanhoMaximoKb: string;
  condicao: { campo: string; operador: (typeof OPERADORES)[number]; valor: string };
}

export interface FormularioEditor {
  id: string;
  titulo: string;
  descricao: string;
  campos: CampoEditor[];
}

const texto = (v: string | number | undefined) => (v === undefined ? "" : String(v));

export function campoParaEditor(campo: Campo): CampoEditor {
  return {
    id: campo.id,
    rotulo: campo.rotulo,
    descricao: campo.descricao,
    tipo: campo.tipo,
    obrigatorio: campo.obrigatorio,
    min: "min" in campo ? texto(campo.min) : "",
    max: "max" in campo ? texto(campo.max) : "",
    padrao: campo.tipo === "texto" && campo.padrao ? { ...campo.padrao } : { regex: "", mensagem: "" },
    opcoes: "opcoes" in campo ? campo.opcoes.map((o) => ({ ...o })) : [],
    extensoes: campo.tipo === "upload" ? campo.extensoes.join(", ") : "",
    tamanhoMaximoKb: campo.tipo === "upload" ? texto(campo.tamanhoMaximoKb) : "",
    condicao: campo.condicao
      ? { campo: campo.condicao.campo, operador: campo.condicao.operador, valor: campo.condicao.valor ?? "" }
      : { campo: "", operador: "igual", valor: "" },
  };
}

export function paraEditor(form: Formulario): FormularioEditor {
  return { id: form.id, titulo: form.titulo, descricao: form.descricao, campos: form.campos.map(campoParaEditor) };
}

export function novoCampo(tipo: TipoCampo, existentes: string[]): CampoEditor {
  let n = existentes.length + 1;
  while (existentes.includes(`campo_${n}`)) n++;
  const comOpcoes = tipo === "selecao" || tipo === "multipla";
  return {
    id: `campo_${n}`,
    rotulo: `Campo ${n}`,
    descricao: "",
    tipo,
    obrigatorio: false,
    min: "",
    max: "",
    padrao: { regex: "", mensagem: "" },
    opcoes: comOpcoes
      ? [
          { valor: "opcao_1", rotulo: "Opção 1" },
          { valor: "opcao_2", rotulo: "Opção 2" },
        ]
      : [],
    extensoes: tipo === "upload" ? ".pdf" : "",
    tamanhoMaximoKb: "",
    condicao: { campo: "", operador: "igual", valor: "" },
  };
}

export const FORMULARIO_VAZIO: Formulario = {
  id: "novo-formulario",
  titulo: "Novo formulário",
  descricao: "",
  campos: [{ id: "nome", rotulo: "Nome", tipo: "texto", descricao: "", obrigatorio: true, min: 3, max: 120 }],
};
