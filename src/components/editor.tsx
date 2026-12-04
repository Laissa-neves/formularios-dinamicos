"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import {
  get,
  useFieldArray,
  useForm,
  useFormContext,
  useWatch,
  FormProvider,
  type Resolver,
} from "react-hook-form";
import { errosPorCaminho } from "@/lib/erros";
import { novoCampo, paraEditor, type FormularioEditor } from "@/lib/editor";
import { formularioSchema, OPERADORES, TIPOS_CAMPO, type Formulario, type TipoCampo } from "@/schemas/formulario";
import { FormularioDinamico } from "./formulario-dinamico";
import { Botao, Cartao, classeEntrada, MensagemErro } from "./ui";

export const NOMES_TIPO: Record<TipoCampo, string> = {
  texto: "Texto",
  numero: "Número",
  data: "Data",
  selecao: "Seleção",
  multipla: "Múltipla escolha",
  upload: "Upload",
};

const NOMES_OPERADOR: Record<(typeof OPERADORES)[number], string> = {
  igual: "for igual a",
  diferente: "for diferente de",
  contem: "contiver",
  maior: "for maior que",
  menor: "for menor que",
  preenchido: "estiver preenchido",
};

// o editor guarda tudo como texto; o mesmo formularioSchema converte e valida
const resolver = zodResolver(formularioSchema) as unknown as Resolver<FormularioEditor, unknown, Formulario>;

// "campos.2.condicao.campo" vira "Campo 3, condicao.campo"
function caminhoLegivel(caminho: string): string {
  return caminho.replace(/^campos\.(\d+)\.?/, (_, i) => `Campo ${Number(i) + 1}, `).replace(/, $/, "");
}

function mensagem(errors: unknown, caminho: string): string | undefined {
  return (get(errors, caminho) as { message?: string } | undefined)?.message;
}

function useErro(caminho: string): string | undefined {
  const {
    formState: { errors },
  } = useFormContext<FormularioEditor>();
  return mensagem(errors, caminho);
}

function Entrada({
  caminho,
  rotulo,
  tipo = "text",
  className = "",
  placeholder,
}: {
  caminho: string;
  rotulo: string;
  tipo?: string;
  className?: string;
  placeholder?: string;
}) {
  const { register } = useFormContext<FormularioEditor>();
  const erro = useErro(caminho);
  const id = `editor-${caminho}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="text-xs font-medium text-stone-700">
        {rotulo}
      </label>
      <input
        id={id}
        type={tipo}
        step={tipo === "number" ? "any" : undefined}
        placeholder={placeholder}
        aria-invalid={erro ? true : undefined}
        className={`${classeEntrada} mt-1`}
        {...register(caminho as never)}
      />
      <MensagemErro>{erro}</MensagemErro>
    </div>
  );
}

function OpcoesEditor({ indice }: { indice: number }) {
  const { control, register } = useFormContext<FormularioEditor>();
  const { fields, append, remove } = useFieldArray({ control, name: `campos.${indice}.opcoes` });
  const erroLista = useErro(`campos.${indice}.opcoes`);
  const {
    formState: { errors },
  } = useFormContext<FormularioEditor>();

  return (
    <fieldset className="sm:col-span-2">
      <legend className="text-xs font-medium text-stone-700">Opções (valor e rótulo)</legend>
      <ul className="mt-1 space-y-2">
        {fields.map((opcao, j) => {
          const erroValor = mensagem(errors, `campos.${indice}.opcoes.${j}.valor`);
          const erroRotulo = mensagem(errors, `campos.${indice}.opcoes.${j}.rotulo`);
          return (
            <li key={opcao.id} className="flex items-start gap-2">
              <div className="flex-1">
                <input
                  aria-label={`Valor da opção ${j + 1}`}
                  aria-invalid={erroValor ? true : undefined}
                  className={classeEntrada}
                  {...register(`campos.${indice}.opcoes.${j}.valor`)}
                />
                <MensagemErro>{erroValor}</MensagemErro>
              </div>
              <div className="flex-1">
                <input
                  aria-label={`Rótulo da opção ${j + 1}`}
                  aria-invalid={erroRotulo ? true : undefined}
                  className={classeEntrada}
                  {...register(`campos.${indice}.opcoes.${j}.rotulo`)}
                />
                <MensagemErro>{erroRotulo}</MensagemErro>
              </div>
              <Botao variante="discreto" onClick={() => remove(j)} aria-label={`Remover opção ${j + 1}`}>
                Remover
              </Botao>
            </li>
          );
        })}
      </ul>
      <MensagemErro>{erroLista}</MensagemErro>
      <Botao
        variante="secundario"
        className="mt-2 px-2 py-1 text-xs"
        onClick={() => append({ valor: `opcao_${fields.length + 1}`, rotulo: `Opção ${fields.length + 1}` })}
      >
        Adicionar opção
      </Botao>
    </fieldset>
  );
}

function CondicaoEditor({ indice }: { indice: number }) {
  const { control, register } = useFormContext<FormularioEditor>();
  const campos = useWatch({ control, name: "campos" });
  const condicao = campos[indice].condicao;
  // só campos que vêm antes podem controlar este
  const anteriores = campos.slice(0, indice);
  const alvo = anteriores.find((c) => c.id === condicao.campo);
  const comOpcoes = alvo && (alvo.tipo === "selecao" || alvo.tipo === "multipla");
  const erroCampo = useErro(`campos.${indice}.condicao.campo`);
  const erroOperador = useErro(`campos.${indice}.condicao.operador`);
  const erroValor = useErro(`campos.${indice}.condicao.valor`);
  const base = `editor-campos.${indice}.condicao`;

  return (
    <fieldset className="rounded-md bg-stone-50 p-3 sm:col-span-2">
      <legend className="sr-only">Condição</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        <div>
          <label htmlFor={`${base}.campo`} className="text-xs font-medium text-stone-700">
            Mostrar quando
          </label>
          <select id={`${base}.campo`} className={`${classeEntrada} mt-1`} {...register(`campos.${indice}.condicao.campo`)}>
            <option value="">Sempre visível</option>
            {condicao.campo && !alvo && (
              // a condição aponta para um campo que ficou depois deste: mostra para a pessoa corrigir
              <option value={condicao.campo}>{condicao.campo} (vem depois deste campo)</option>
            )}
            {anteriores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.rotulo || c.id}
              </option>
            ))}
          </select>
          <MensagemErro>{erroCampo}</MensagemErro>
        </div>
        {condicao.campo && (
          <>
            <div>
              <label htmlFor={`${base}.operador`} className="text-xs font-medium text-stone-700">
                Operador
              </label>
              <select
                id={`${base}.operador`}
                className={`${classeEntrada} mt-1`}
                {...register(`campos.${indice}.condicao.operador`)}
              >
                {OPERADORES.map((op) => (
                  <option key={op} value={op}>
                    {NOMES_OPERADOR[op]}
                  </option>
                ))}
              </select>
              <MensagemErro>{erroOperador}</MensagemErro>
            </div>
            {condicao.operador !== "preenchido" && (
              <div>
                <label htmlFor={`${base}.valor`} className="text-xs font-medium text-stone-700">
                  Valor
                </label>
                {comOpcoes ? (
                  <select id={`${base}.valor`} className={`${classeEntrada} mt-1`} {...register(`campos.${indice}.condicao.valor`)}>
                    <option value="">Escolha</option>
                    {alvo.opcoes.map((o) => (
                      <option key={o.valor} value={o.valor}>
                        {o.rotulo}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input id={`${base}.valor`} className={`${classeEntrada} mt-1`} {...register(`campos.${indice}.condicao.valor`)} />
                )}
                <MensagemErro>{erroValor}</MensagemErro>
              </div>
            )}
          </>
        )}
      </div>
    </fieldset>
  );
}

function CampoEditorCartao({
  indice,
  total,
  aoMover,
  aoRemover,
}: {
  indice: number;
  total: number;
  aoMover: (de: number, para: number) => void;
  aoRemover: (indice: number) => void;
}) {
  const { control, register } = useFormContext<FormularioEditor>();
  const tipo = useWatch({ control, name: `campos.${indice}.tipo` });
  const rotulo = useWatch({ control, name: `campos.${indice}.rotulo` });
  const caminho = (resto: string) => `campos.${indice}.${resto}`;
  const erroDescricao = useErro(caminho("descricao"));

  return (
    <li className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-stone-900">
          {indice + 1}. {rotulo || "Sem rótulo"} <span className="font-normal text-stone-500">({NOMES_TIPO[tipo]})</span>
        </p>
        <div className="flex gap-1">
          <Botao variante="discreto" disabled={indice === 0} onClick={() => aoMover(indice, indice - 1)} aria-label={`Subir campo ${indice + 1}`}>
            Subir
          </Botao>
          <Botao
            variante="discreto"
            disabled={indice === total - 1}
            onClick={() => aoMover(indice, indice + 1)}
            aria-label={`Descer campo ${indice + 1}`}
          >
            Descer
          </Botao>
          <Botao variante="discreto" disabled={total === 1} onClick={() => aoRemover(indice)} aria-label={`Remover campo ${indice + 1}`}>
            Remover
          </Botao>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Entrada caminho={caminho("rotulo")} rotulo="Rótulo" />
        <Entrada caminho={caminho("id")} rotulo="Id (chave no payload)" />
        <div>
          <label htmlFor={`editor-${caminho("tipo")}`} className="text-xs font-medium text-stone-700">
            Tipo
          </label>
          <select id={`editor-${caminho("tipo")}`} className={`${classeEntrada} mt-1`} {...register(`campos.${indice}.tipo`)}>
            {TIPOS_CAMPO.map((t) => (
              <option key={t} value={t}>
                {NOMES_TIPO[t]}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-stone-800">
          <input type="checkbox" className="size-4 accent-marca" {...register(`campos.${indice}.obrigatorio`)} />
          Obrigatório
        </label>
        <div className="sm:col-span-2">
          <label htmlFor={`editor-${caminho("descricao")}`} className="text-xs font-medium text-stone-700">
            Descrição (aparece como ajuda e vai de contexto para a IA)
          </label>
          <textarea
            id={`editor-${caminho("descricao")}`}
            rows={2}
            className={`${classeEntrada} mt-1`}
            {...register(`campos.${indice}.descricao`)}
          />
          <MensagemErro>{erroDescricao}</MensagemErro>
        </div>

        {tipo === "texto" && (
          <>
            <Entrada caminho={caminho("min")} rotulo="Mínimo de caracteres" tipo="number" />
            <Entrada caminho={caminho("max")} rotulo="Máximo de caracteres" tipo="number" />
            <Entrada caminho={caminho("padrao.regex")} rotulo="Regex (valor inteiro)" placeholder="[A-Z]{2}\d{4}" />
            <Entrada caminho={caminho("padrao.mensagem")} rotulo="Mensagem quando não casar" />
          </>
        )}
        {tipo === "numero" && (
          <>
            <Entrada caminho={caminho("min")} rotulo="Mínimo" tipo="number" />
            <Entrada caminho={caminho("max")} rotulo="Máximo" tipo="number" />
          </>
        )}
        {tipo === "data" && (
          <>
            <Entrada caminho={caminho("min")} rotulo="Data mínima" tipo="date" />
            <Entrada caminho={caminho("max")} rotulo="Data máxima" tipo="date" />
          </>
        )}
        {(tipo === "selecao" || tipo === "multipla") && <OpcoesEditor indice={indice} />}
        {tipo === "multipla" && (
          <>
            <Entrada caminho={caminho("min")} rotulo="Mínimo de marcadas" tipo="number" />
            <Entrada caminho={caminho("max")} rotulo="Máximo de marcadas" tipo="number" />
          </>
        )}
        {tipo === "upload" && (
          <>
            <Entrada caminho={caminho("extensoes")} rotulo="Extensões aceitas" placeholder=".pdf, .jpg" />
            <Entrada caminho={caminho("tamanhoMaximoKb")} rotulo="Tamanho máximo (KB)" tipo="number" />
          </>
        )}
        {indice > 0 && <CondicaoEditor indice={indice} />}
      </div>
    </li>
  );
}

export function Editor({ inicial }: { inicial: Formulario }) {
  const metodos = useForm<FormularioEditor, unknown, Formulario>({
    resolver,
    defaultValues: paraEditor(inicial),
    mode: "onChange",
  });
  const { control, handleSubmit, reset } = metodos;
  // keyName evita conflito com o "id" de cada campo do schema
  const { fields, append, move, remove } = useFieldArray({ control, name: "campos", keyName: "chave" });
  const [tipoNovo, setTipoNovo] = useState<TipoCampo>("texto");
  const [aviso, setAviso] = useState<string | null>(null);
  const [importacao, setImportacao] = useState("");
  const [erroImportacao, setErroImportacao] = useState<string | null>(null);

  const estado = useWatch({ control });
  const previa = formularioSchema.safeParse(estado);
  const problemas = previa.success ? [] : Object.entries(errosPorCaminho(previa.error.issues)).slice(0, 5);
  const json = previa.success ? JSON.stringify(previa.data, null, 2) : null;

  const adicionar = () => append(novoCampo(tipoNovo, (estado.campos ?? []).map((c) => c?.id ?? "")));

  const copiar = handleSubmit(async (form) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(form, null, 2));
      setAviso("JSON válido e copiado.");
    } catch {
      setAviso("JSON válido. Copie pelo painel abaixo.");
    }
  });

  const importar = () => {
    try {
      const resultado = formularioSchema.safeParse(JSON.parse(importacao));
      if (!resultado.success) {
        const [caminho, mensagem] = Object.entries(errosPorCaminho(resultado.error.issues))[0];
        setErroImportacao(`${caminhoLegivel(caminho)}: ${mensagem}`);
        return;
      }
      reset(paraEditor(resultado.data));
      setErroImportacao(null);
      setImportacao("");
    } catch {
      setErroImportacao("Não é um JSON válido.");
    }
  };

  return (
    <FormProvider {...metodos}>
      <div className="grid gap-6 lg:grid-cols-2">
        <form noValidate onSubmit={copiar} aria-label="Editor do formulário" className="space-y-4">
          <Cartao>
            <h2 className="text-sm font-semibold text-stone-900">Formulário</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Entrada caminho="titulo" rotulo="Título" />
              <Entrada caminho="id" rotulo="Id" />
              <Entrada caminho="descricao" rotulo="Descrição" className="sm:col-span-2" />
            </div>
          </Cartao>

          <ol className="space-y-3" aria-label="Campos">
            {fields.map((campo, indice) => (
              <CampoEditorCartao key={campo.chave} indice={indice} total={fields.length} aoMover={move} aoRemover={remove} />
            ))}
          </ol>

          <Cartao className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="tipo-novo" className="text-xs font-medium text-stone-700">
                Tipo do novo campo
              </label>
              <select
                id="tipo-novo"
                className={`${classeEntrada} mt-1`}
                value={tipoNovo}
                onChange={(e) => setTipoNovo(e.target.value as TipoCampo)}
              >
                {TIPOS_CAMPO.map((t) => (
                  <option key={t} value={t}>
                    {NOMES_TIPO[t]}
                  </option>
                ))}
              </select>
            </div>
            <Botao variante="secundario" onClick={adicionar}>
              Adicionar campo
            </Botao>
            <Botao type="submit" className="ml-auto">
              Validar e copiar JSON
            </Botao>
            {aviso && (
              <p role="status" className="w-full text-sm text-emerald-800">
                {aviso}
              </p>
            )}
          </Cartao>

          <Cartao>
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-stone-900">Importar JSON</summary>
              <label htmlFor="importar-json" className="mt-3 block text-xs text-stone-600">
                Cole um schema no formato dos exemplos. Ele passa pela mesma validação antes de entrar no editor.
              </label>
              <textarea
                id="importar-json"
                rows={6}
                value={importacao}
                onChange={(e) => setImportacao(e.target.value)}
                className={`${classeEntrada} mt-2 font-mono text-xs`}
              />
              <MensagemErro>{erroImportacao}</MensagemErro>
              <Botao variante="secundario" className="mt-2" onClick={importar} disabled={!importacao.trim()}>
                Importar
              </Botao>
            </details>
          </Cartao>
        </form>

        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <h2 className="text-sm font-semibold text-stone-900">Pré-visualização</h2>
          {previa.success ? (
            // remonta a prévia quando o schema muda, para o RHF partir dos valores iniciais certos
            <FormularioDinamico key={json} formulario={previa.data} compacto />
          ) : (
            <Cartao>
              <p className="text-sm text-stone-700">O schema tem problemas. A prévia volta quando forem corrigidos:</p>
              <ul className="mt-2 list-inside list-disc text-sm text-red-700">
                {problemas.map(([caminho, mensagem]) => (
                  <li key={caminho}>
                    <span className="font-mono text-xs">{caminhoLegivel(caminho)}</span>: {mensagem}
                  </li>
                ))}
              </ul>
            </Cartao>
          )}
          {json && (
            <Cartao>
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-stone-900">JSON do schema</summary>
                <pre className="mt-3 max-h-96 overflow-auto rounded-md bg-stone-900 p-3 font-mono text-xs text-stone-100">{json}</pre>
              </details>
            </Cartao>
          )}
        </div>
      </div>
    </FormProvider>
  );
}
