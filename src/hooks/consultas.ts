"use client";

import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { FormularioPreenchido } from "@/schemas/formulario";

export function useEnviar() {
  return useMutation({ mutationFn: (preenchido: FormularioPreenchido) => api.enviar(preenchido) });
}

export function useAnaliseIa() {
  return useMutation({ mutationFn: (preenchido: FormularioPreenchido) => api.analisar(preenchido) });
}
