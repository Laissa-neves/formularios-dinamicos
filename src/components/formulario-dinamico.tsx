"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useAnaliseIa, useEnviar } from "@/hooks/consultas";
import { ErroApi } from "@/lib/api";
import { camposVisiveis, type Valores } from "@/lib/condicao";
import { gerarSchemaZod, type ValoresValidados } from "@/lib/gerar-schema";
import { preencher } from "@/lib/payload";
import type { Campo, Formulario } from "@/schemas/formulario";
import type { Sugestao } from "@/schemas/ia";
import { CampoFormulario } from "./campo";
import { Botao, Cartao } from "./ui";

export function valoresIniciais(campos: Campo[]): Valores {
  return Object.fromEntries(
    campos.map((campo) => [campo.id, campo.tipo === "multipla" ? [] : campo.tipo === "upload" ? null : ""]),
  );
}

function textoSugestao(campo: Campo | undefined, sugestao: Sugestao): string {
  if (campo && (campo.tipo === "selecao" || campo.tipo === "multipla")) {
    const valores = Array.isArray(sugestao.valor) ? sugestao.valor : [sugestao.valor];
    return valores.map((v) => campo.opcoes.find((o) => o.valor === v)?.rotulo ?? String(v)).join(", ");
  }
  return sugestao.texto;
}

export function FormularioDinamico({ formulario, compacto = false }: { formulario: Formulario; compacto?: boolean }) {
  const { campos } = formulario;
  // o schema Zod é montado em tempo de execução a partir do JSON
  const schema = useMemo(() => gerarSchemaZod(campos), [campos]);
  const iniciais = useMemo(() => valoresIniciais(campos), [campos]);

  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitted },
  } = useForm<Valores, unknown, ValoresValidados>({
    resolver: zodResolver(schema),
    defaultValues: iniciais,
    mode: "onTouched",
  });

  const valores = useWatch({ control });
  const visiveis = camposVisiveis(campos, valores);

  const envio = useEnviar();
  const analise = useAnaliseIa();
  const [aplicadas, setAplicadas] = useState<string[]>([]);

  const porId = new Map(campos.map((campo) => [campo.id, campo]));
  const alertas = new Map((analise.data?.inconsistencias ?? []).map((item) => [item.campo, item.mensagem]));
  const sugestoes = (analise.data?.sugestoes ?? []).filter((s) => !aplicadas.includes(s.campo) && visiveis.has(s.campo));

  const enviar = handleSubmit((validados) => {
    envio.mutate(preencher(formulario, validados), {
      onError: (erro) => {
        // o servidor valida de novo; se discordar, o erro aparece no campo
        if (erro instanceof ErroApi) {
          for (const [campo, mensagem] of Object.entries(erro.erros)) {
            if (porId.has(campo)) setError(campo, { message: mensagem });
          }
        }
      },
    });
  });

  const revisar = () => {
    setAplicadas([]);
    analise.mutate(preencher(formulario, getValues()));
  };

  const aplicar = (sugestao: Sugestao) => {
    setValue(sugestao.campo, sugestao.valor, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
    setAplicadas((atual) => [...atual, sugestao.campo]);
  };

  const limpar = () => {
    reset(iniciais);
    envio.reset();
    analise.reset();
  };

  const quantidadeErros = Object.keys(errors).length;

  return (
    <div className={compacto ? "grid gap-6" : "grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"}>
      <Cartao>
        <h2 className="text-lg font-semibold text-stone-900">{formulario.titulo}</h2>
        {formulario.descricao && <p className="mt-1 text-sm text-stone-600">{formulario.descricao}</p>}
        <p className="mt-1 text-xs text-stone-500">
          Campos com <span className="text-red-700">*</span> são obrigatórios.
        </p>

        <form noValidate onSubmit={enviar} aria-label={formulario.titulo} className="mt-6 space-y-5">
          {campos
            .filter((campo) => visiveis.has(campo.id))
            .map((campo) => (
              <CampoFormulario
                key={campo.id}
                campo={campo}
                register={register}
                control={control}
                erro={errors[campo.id]?.message as string | undefined}
                alerta={alertas.get(campo.id)}
              />
            ))}

          {isSubmitted && quantidadeErros > 0 && (
            <p role="alert" className="text-sm text-red-700">
              {quantidadeErros === 1 ? "Um campo precisa de ajuste." : `${quantidadeErros} campos precisam de ajuste.`}
            </p>
          )}

          <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-5">
            <Botao type="submit" disabled={envio.isPending}>
              {envio.isPending ? "Enviando..." : "Enviar"}
            </Botao>
            <Botao variante="secundario" onClick={revisar} disabled={analise.isPending}>
              {analise.isPending ? "Revisando..." : "Revisar com IA"}
            </Botao>
            <Botao variante="discreto" onClick={limpar}>
              Limpar
            </Botao>
          </div>
        </form>
      </Cartao>

      <div className="space-y-6">
        <Cartao>
          <h3 className="text-sm font-semibold text-stone-900">Revisão da IA</h3>
          {!analise.data && !analise.isError && (
            <p className="mt-2 text-sm text-stone-600">
              Usa a descrição de cada campo para sugerir valores nos campos vazios e apontar respostas que não combinam.
            </p>
          )}
          {analise.isError && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {analise.error.message}
            </p>
          )}
          {analise.data && (
            <div className="mt-2 space-y-4 text-sm" aria-live="polite">
              <p className="text-xs text-stone-500">
                Modo {analise.data.modo === "simulado" ? "simulado (regras fixas, sem modelo)" : "Anthropic"}
              </p>
              {sugestoes.length === 0 && analise.data.inconsistencias.length === 0 && (
                <p className="text-stone-600">Nada a sugerir ou apontar.</p>
              )}
              {sugestoes.length > 0 && (
                <ul className="space-y-2">
                  {sugestoes.map((sugestao) => {
                    const campo = porId.get(sugestao.campo);
                    return (
                      <li key={sugestao.campo} className="rounded-md bg-marca-suave p-3">
                        <p className="font-medium text-stone-900">{campo?.rotulo ?? sugestao.campo}</p>
                        <p className="text-stone-800">{textoSugestao(campo, sugestao)}</p>
                        <p className="mt-1 text-xs text-stone-500">{sugestao.motivo}</p>
                        <Botao variante="secundario" className="mt-2 px-2 py-1 text-xs" onClick={() => aplicar(sugestao)}>
                          Aplicar
                        </Botao>
                      </li>
                    );
                  })}
                </ul>
              )}
              {analise.data.inconsistencias.length > 0 && (
                <ul className="space-y-2">
                  {analise.data.inconsistencias.map((item) => (
                    <li key={`${item.campo}-${item.mensagem}`} className="rounded-md bg-amber-50 p-3 text-amber-900">
                      <span className="font-medium">{porId.get(item.campo)?.rotulo ?? item.campo}:</span> {item.mensagem}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Cartao>

        {(envio.data || envio.isError) && (
          <Cartao>
            <h3 className="text-sm font-semibold text-stone-900">Resposta do servidor</h3>
            {envio.isError && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {envio.error.message}
              </p>
            )}
            {envio.data && (
              <>
                <p className="mt-2 text-sm text-emerald-800" role="status">
                  Recebido e validado de novo no servidor.
                </p>
                <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-stone-900 p-3 font-mono text-xs text-stone-100">
                  {JSON.stringify(envio.data.payload, null, 2)}
                </pre>
              </>
            )}
          </Cartao>
        )}
      </div>
    </div>
  );
}
