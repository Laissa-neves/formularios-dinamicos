import { z } from "zod";
import type { Campo } from "@/schemas/formulario";
import { camposVisiveis, vazio, type Valores } from "./condicao";

export const arquivoSchema = z.object({
  nome: z.string().min(1),
  tamanho: z.number().int().nonnegative(),
  tipo: z.string(),
});
export type Arquivo = z.infer<typeof arquivoSchema>;

const OBRIGATORIO = "Campo obrigatório.";
const LIMITE_TEXTO = 5000;

const plural = (n: number, singular: string, varios: string) => `${n} ${n === 1 ? singular : varios}`;

function formatarData(iso: string) {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function dataReal(iso: string) {
  const data = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(iso);
}

function extensao(nome: string) {
  const ponto = nome.lastIndexOf(".");
  return ponto === -1 ? "" : nome.slice(ponto).toLowerCase();
}

// Schema do valor de um campo, já com mensagens em português.
// Recebe o valor como vem do formulário (número digitado chega como texto).
export function schemaDoCampo(campo: Campo): z.ZodType {
  let schema: z.ZodType;

  switch (campo.tipo) {
    case "texto": {
      let texto = z.string({ error: "Valor inválido." }).max(LIMITE_TEXTO, `Use no máximo ${LIMITE_TEXTO} caracteres.`);
      if (campo.min !== undefined) texto = texto.min(campo.min, `Use pelo menos ${plural(campo.min, "caractere", "caracteres")}.`);
      if (campo.max !== undefined) texto = texto.max(campo.max, `Use no máximo ${plural(campo.max, "caractere", "caracteres")}.`);
      if (campo.padrao) {
        // o padrão precisa casar com o valor inteiro, não só com um pedaço
        const regex = new RegExp(`^(?:${campo.padrao.regex})$`, "u");
        texto = texto.regex(regex, campo.padrao.mensagem);
      }
      schema = texto;
      break;
    }
    case "numero": {
      let numero = z.number({ error: "Informe um número." });
      if (campo.min !== undefined) numero = numero.min(campo.min, `O mínimo é ${campo.min}.`);
      if (campo.max !== undefined) numero = numero.max(campo.max, `O máximo é ${campo.max}.`);
      schema = z.preprocess((v) => (typeof v === "string" ? Number(v.replace(",", ".")) : v), numero);
      break;
    }
    case "data": {
      let data = z
        .string({ error: "Data inválida." })
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.")
        .refine(dataReal, "Data inválida.");
      const { min, max } = campo;
      if (min) data = data.refine((v) => v >= min, `A data não pode ser antes de ${formatarData(min)}.`);
      if (max) data = data.refine((v) => v <= max, `A data não pode ser depois de ${formatarData(max)}.`);
      schema = data;
      break;
    }
    case "selecao": {
      const valores = campo.opcoes.map((o) => o.valor) as [string, ...string[]];
      schema = z.enum(valores, { error: "Escolha uma das opções." });
      break;
    }
    case "multipla": {
      const valores = campo.opcoes.map((o) => o.valor) as [string, ...string[]];
      let lista = z.array(z.enum(valores, { error: "Opção inválida." }), { error: "Valor inválido." });
      if (campo.min !== undefined) lista = lista.min(campo.min, `Marque pelo menos ${plural(campo.min, "opção", "opções")}.`);
      if (campo.max !== undefined) lista = lista.max(campo.max, `Marque no máximo ${plural(campo.max, "opção", "opções")}.`);
      schema = lista.refine((v) => new Set(v).size === v.length, "Opção repetida.");
      break;
    }
    case "upload": {
      const { extensoes, tamanhoMaximoKb } = campo;
      let arquivo = arquivoSchema;
      if (extensoes.length) {
        arquivo = arquivo.refine((a) => extensoes.includes(extensao(a.nome)), `Envie um arquivo ${extensoes.join(", ")}.`);
      }
      if (tamanhoMaximoKb !== undefined) {
        arquivo = arquivo.refine((a) => a.tamanho <= tamanhoMaximoKb * 1024, `O arquivo passa de ${tamanhoMaximoKb} KB.`);
      }
      schema = arquivo;
      break;
    }
  }

  // vazio vira undefined: obrigatório reclama com uma mensagem só, opcional aceita
  const normalizar = (v: unknown) => (vazio(v) ? undefined : typeof v === "string" ? v.trim() : v);
  if (!campo.obrigatorio) return z.preprocess(normalizar, schema.optional());
  return z.preprocess(normalizar, z.any().refine((v) => v !== undefined, OBRIGATORIO).pipe(schema));
}

export type ValoresValidados = Record<string, unknown>;

// Monta o schema Zod do formulário inteiro a partir dos campos do JSON.
// Campo condicional que está oculto não é validado e sai do resultado.
export function gerarSchemaZod(campos: Campo[]): z.ZodType<ValoresValidados, Valores> {
  const schemas = new Map(campos.map((campo) => [campo.id, schemaDoCampo(campo)]));

  return z
    .record(z.string(), z.unknown(), { error: "Envie um objeto com os valores." })
    .superRefine((valores, ctx) => {
      const visiveis = camposVisiveis(campos, valores);
      for (const campo of campos) {
        if (!visiveis.has(campo.id)) continue;
        const resultado = schemas.get(campo.id)!.safeParse(valores[campo.id]);
        if (resultado.success) continue;
        for (const issue of resultado.error.issues) {
          ctx.addIssue({ code: "custom", message: issue.message, path: [campo.id, ...issue.path] });
        }
      }
    })
    .transform((valores) => {
      const visiveis = camposVisiveis(campos, valores);
      const saida: ValoresValidados = {};
      for (const campo of campos) {
        if (!visiveis.has(campo.id)) continue;
        const valor = schemas.get(campo.id)!.parse(valores[campo.id]);
        if (valor !== undefined) saida[campo.id] = valor;
      }
      return saida;
    });
}
