import type { Campo } from "@/schemas/formulario";
import type { RespostaModelo } from "@/schemas/ia";
import type { Valores } from "../condicao";

export interface EntradaIa {
  titulo: string;
  descricao: string;
  // só os campos visíveis com as respostas atuais
  campos: Campo[];
  valores: Valores;
  // data de referência no formato AAAA-MM-DD, para a IA saber o que é futuro
  hoje: string;
}

export interface ProvedorIa {
  readonly nome: "simulado" | "anthropic";
  analisar(entrada: EntradaIa): Promise<RespostaModelo>;
}
