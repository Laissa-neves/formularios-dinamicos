import { z } from "zod";

// Schema do próprio JSON que descreve um formulário. Vale para os exemplos,
// para o editor visual e para o corpo que chega na rota de envio.

export const TIPOS_CAMPO = ["texto", "numero", "data", "selecao", "multipla", "upload"] as const;
export const OPERADORES = ["igual", "diferente", "contem", "maior", "menor", "preenchido"] as const;

const ID = /^[a-z][a-z0-9_]*$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

// O editor visual guarda tudo como texto e objetos sempre presentes. Estes pré-processamentos
// deixam o mesmo schema aceitar o JSON escrito à mão e o estado do editor.
const semValor = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");
const paraNumero = (v: unknown) => {
  if (semValor(v) || (typeof v === "number" && Number.isNaN(v))) return undefined;
  return typeof v === "string" ? Number(v.replace(",", ".")) : v;
};

const numeroOpcional = z.preprocess(paraNumero, z.number({ error: "Informe um número." }).optional());
const inteiroOpcional = z.preprocess(
  paraNumero,
  z.number({ error: "Informe um número." }).int("Use um número inteiro.").min(0, "Não pode ser negativo.").optional(),
);
const dataOpcional = z.preprocess(
  (v) => (semValor(v) ? undefined : v),
  z.string().regex(DATA, "Use o formato AAAA-MM-DD.").optional(),
);
const textoOpcional = z.preprocess((v) => (semValor(v) ? undefined : v), z.string().trim().optional());

export const opcaoSchema = z.object({
  valor: z.string().trim().min(1, "Informe o valor.").max(60),
  rotulo: z.string().trim().min(1, "Informe o rótulo.").max(120),
});

export const condicaoSchema = z.object({
  campo: z.string().min(1, "Escolha o campo."),
  operador: z.enum(OPERADORES),
  valor: textoOpcional,
});

export const padraoSchema = z.object({
  regex: z.string().min(1, "Informe a expressão.").max(200, "Expressão com mais de 200 caracteres."),
  mensagem: z.string().trim().min(1, "Informe a mensagem de erro.").max(200),
});

const base = {
  id: z
    .string()
    .trim()
    .regex(ID, "Use letras minúsculas, números e _ (começando por letra).")
    .max(40),
  rotulo: z.string().trim().min(1, "Informe o rótulo.").max(120),
  // também é o contexto que a IA recebe sobre o campo
  descricao: z.string().trim().max(500).default(""),
  obrigatorio: z.boolean().default(false),
  // condição sem campo escolhido é o mesmo que sem condição
  condicao: z.preprocess(
    (v) => (v && typeof v === "object" && "campo" in v && semValor(v.campo) ? undefined : v),
    condicaoSchema.optional(),
  ),
};

export const campoTextoSchema = z.object({
  ...base,
  tipo: z.literal("texto"),
  min: inteiroOpcional,
  max: inteiroOpcional,
  padrao: z.preprocess(
    (v) => (v && typeof v === "object" && "regex" in v && semValor(v.regex) ? undefined : v),
    padraoSchema.optional(),
  ),
});

export const campoNumeroSchema = z.object({
  ...base,
  tipo: z.literal("numero"),
  min: numeroOpcional,
  max: numeroOpcional,
});

export const campoDataSchema = z.object({
  ...base,
  tipo: z.literal("data"),
  min: dataOpcional,
  max: dataOpcional,
});

export const campoSelecaoSchema = z.object({
  ...base,
  tipo: z.literal("selecao"),
  opcoes: z.array(opcaoSchema).min(1, "Inclua pelo menos uma opção."),
});

export const campoMultiplaSchema = z.object({
  ...base,
  tipo: z.literal("multipla"),
  opcoes: z.array(opcaoSchema).min(1, "Inclua pelo menos uma opção."),
  // quantidade de opções marcadas
  min: inteiroOpcional,
  max: inteiroOpcional,
});

export const campoUploadSchema = z.object({
  ...base,
  tipo: z.literal("upload"),
  // extensões aceitas, como ".pdf"
  extensoes: z.preprocess(
    (v) => (typeof v === "string" ? v.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean) : v),
    z.array(z.string().regex(/^\.[a-z0-9]+$/, "Use extensões como .pdf, separadas por vírgula.")).default([]),
  ),
  tamanhoMaximoKb: inteiroOpcional,
});

export const campoSchema = z.discriminatedUnion("tipo", [
  campoTextoSchema,
  campoNumeroSchema,
  campoDataSchema,
  campoSelecaoSchema,
  campoMultiplaSchema,
  campoUploadSchema,
]);

const cabecalho = {
  id: z.string().trim().regex(/^[a-z][a-z0-9-]*$/, "Use letras minúsculas, números e hífen.").max(60),
  titulo: z.string().trim().min(1, "Informe o título.").max(120),
  descricao: z.string().trim().max(500).default(""),
};

export type Campo = z.infer<typeof campoSchema>;
export type TipoCampo = Campo["tipo"];
export type Condicao = z.infer<typeof condicaoSchema>;
export type Opcao = z.infer<typeof opcaoSchema>;

function regexValida(regex: string): boolean {
  try {
    new RegExp(regex, "u");
    return true;
  } catch {
    return false;
  }
}

const ehNumero = (v: string | undefined) => v !== undefined && v.trim() !== "" && Number.isFinite(Number(v));

// Regras que dependem de mais de um campo: ids únicos, limites coerentes e condições que fazem sentido.
function validarCampos(campos: Campo[], ctx: z.RefinementCtx) {
  const anteriores = new Map<string, Campo>();

  campos.forEach((campo, i) => {
    const caminho = (...resto: (string | number)[]) => ["campos", i, ...resto];

    if (anteriores.has(campo.id)) {
      ctx.addIssue({ code: "custom", message: `O id "${campo.id}" já foi usado.`, path: caminho("id") });
    }

    if ("min" in campo && "max" in campo && campo.min !== undefined && campo.max !== undefined && campo.min > campo.max) {
      ctx.addIssue({ code: "custom", message: "O mínimo é maior que o máximo.", path: caminho("max") });
    }

    if (campo.tipo === "texto" && campo.padrao && !regexValida(campo.padrao.regex)) {
      ctx.addIssue({ code: "custom", message: "Expressão regular inválida.", path: caminho("padrao", "regex") });
    }

    if (campo.tipo === "selecao" || campo.tipo === "multipla") {
      const valores = campo.opcoes.map((o) => o.valor);
      valores.forEach((valor, j) => {
        if (valores.indexOf(valor) !== j) {
          ctx.addIssue({ code: "custom", message: "Valor de opção repetido.", path: caminho("opcoes", j, "valor") });
        }
      });
      if (campo.tipo === "multipla" && campo.max !== undefined && campo.max > campo.opcoes.length) {
        ctx.addIssue({ code: "custom", message: "O máximo passa do número de opções.", path: caminho("max") });
      }
    }

    if (campo.condicao) {
      const { operador, valor } = campo.condicao;
      // só pode depender de campo que vem antes: evita ciclo e mantém a leitura de cima para baixo
      const alvo = anteriores.get(campo.condicao.campo);
      const erro = (message: string, ...resto: string[]) =>
        ctx.addIssue({ code: "custom", message, path: caminho("condicao", ...resto) });

      if (!alvo) {
        erro("A condição precisa apontar para um campo que vem antes.", "campo");
      } else if (operador !== "preenchido" && valor === undefined) {
        erro("Informe o valor da condição.", "valor");
      } else if ((operador === "maior" || operador === "menor") && (alvo.tipo !== "numero" || !ehNumero(valor))) {
        erro("Maior e menor só valem para campo de número, com valor numérico.", "operador");
      } else if (operador === "contem" && alvo.tipo !== "multipla") {
        erro("Contém só vale para campo de múltipla escolha.", "operador");
      } else if (
        (alvo.tipo === "selecao" || alvo.tipo === "multipla") &&
        operador !== "preenchido" &&
        !alvo.opcoes.some((o) => o.valor === valor)
      ) {
        erro("O valor não é uma das opções do campo.", "valor");
      }
    }

    anteriores.set(campo.id, campo);
  });
}

export const formularioSchema = z
  .object({
    ...cabecalho,
    campos: z.array(campoSchema).min(1, "Inclua pelo menos um campo.").max(50, "No máximo 50 campos."),
  })
  .superRefine((form, ctx) => validarCampos(form.campos, ctx));

export type Formulario = z.infer<typeof formularioSchema>;
// o que o editor guarda antes de validar (campos numéricos podem estar vazios, por exemplo)
export type FormularioEntrada = z.input<typeof formularioSchema>;

// O mesmo JSON, com o valor de cada campo. É o payload que vai para o back-end.
export const formularioPreenchidoSchema = z
  .object({
    ...cabecalho,
    campos: z
      .array(z.intersection(campoSchema, z.object({ valor: z.unknown() })))
      .min(1)
      .max(50),
  })
  .superRefine((form, ctx) => validarCampos(form.campos, ctx));

export type FormularioPreenchido = z.infer<typeof formularioPreenchidoSchema>;
