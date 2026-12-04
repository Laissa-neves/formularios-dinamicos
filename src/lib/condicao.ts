import type { Campo, Condicao } from "@/schemas/formulario";

export type Valores = Record<string, unknown>;

export function vazio(valor: unknown): boolean {
  if (valor === undefined || valor === null) return true;
  if (typeof valor === "string") return valor.trim() === "";
  if (typeof valor === "number") return Number.isNaN(valor);
  if (Array.isArray(valor)) return valor.length === 0;
  return false;
}

// Compara com o valor cru do formulário: número digitado ainda chega como texto.
export function avaliarCondicao(condicao: Condicao, valor: unknown): boolean {
  const esperado = condicao.valor ?? "";
  switch (condicao.operador) {
    case "preenchido":
      return !vazio(valor);
    case "igual":
      return !vazio(valor) && String(valor) === esperado;
    case "diferente":
      return !vazio(valor) && String(valor) !== esperado;
    case "contem":
      return Array.isArray(valor) && valor.includes(esperado);
    case "maior":
    case "menor": {
      if (vazio(valor)) return false;
      const numero = Number(String(valor).replace(",", "."));
      if (!Number.isFinite(numero)) return false;
      return condicao.operador === "maior" ? numero > Number(esperado) : numero < Number(esperado);
    }
  }
}

// Um campo aparece quando a condição dele é verdadeira e o campo de que depende também aparece.
// As condições só apontam para campos anteriores, então uma passada em ordem resolve a cadeia.
export function camposVisiveis(campos: Campo[], valores: Valores): Set<string> {
  const visiveis = new Set<string>();
  for (const campo of campos) {
    const { condicao } = campo;
    if (!condicao || (visiveis.has(condicao.campo) && avaliarCondicao(condicao, valores[condicao.campo]))) {
      visiveis.add(campo.id);
    }
  }
  return visiveis;
}
