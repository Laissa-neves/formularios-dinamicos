import type { Formulario, FormularioPreenchido } from "@/schemas/formulario";
import type { Valores } from "./condicao";

// O payload é o próprio JSON do formulário com o valor de cada campo.
// Campo oculto ou vazio vai com valor null, para o back-end saber que ele existia.
export function preencher(form: Formulario, valores: Valores): FormularioPreenchido {
  return {
    ...form,
    campos: form.campos.map((campo) => ({ ...campo, valor: valores[campo.id] ?? null })),
  };
}

export function extrairValores(preenchido: FormularioPreenchido): Valores {
  return Object.fromEntries(preenchido.campos.map((campo) => [campo.id, campo.valor]));
}

export function semValores(preenchido: FormularioPreenchido): Formulario {
  return {
    ...preenchido,
    campos: preenchido.campos.map((campo) => {
      const copia: Record<string, unknown> = { ...campo };
      delete copia.valor;
      return copia as Formulario["campos"][number];
    }),
  };
}
