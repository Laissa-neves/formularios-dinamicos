"use client";

import { Controller, type Control, type UseFormRegister } from "react-hook-form";
import type { Valores } from "@/lib/condicao";
import type { Arquivo } from "@/lib/gerar-schema";
import type { Campo } from "@/schemas/formulario";
import { classeEntrada, MensagemErro } from "./ui";

interface Props {
  campo: Campo;
  register: UseFormRegister<Valores>;
  control: Control<Valores>;
  erro?: string;
  alerta?: string;
}

function dica(campo: Campo): string | null {
  switch (campo.tipo) {
    case "texto":
      if (campo.min !== undefined && campo.max !== undefined) return `De ${campo.min} a ${campo.max} caracteres.`;
      if (campo.max !== undefined) return `Até ${campo.max} caracteres.`;
      return null;
    case "numero":
      if (campo.min !== undefined && campo.max !== undefined) return `De ${campo.min} a ${campo.max}.`;
      return null;
    case "multipla":
      if (campo.min !== undefined && campo.max !== undefined) return `De ${campo.min} a ${campo.max} opções.`;
      if (campo.max !== undefined) return `Até ${campo.max} opções.`;
      return null;
    case "upload": {
      const partes = [];
      if (campo.extensoes.length) partes.push(campo.extensoes.join(", "));
      if (campo.tamanhoMaximoKb) partes.push(`até ${campo.tamanhoMaximoKb} KB`);
      return partes.length ? partes.join(", ") : null;
    }
    default:
      return null;
  }
}

export function CampoFormulario({ campo, register, control, erro, alerta }: Props) {
  const idEntrada = `campo-${campo.id}`;
  const idAjuda = `${idEntrada}-ajuda`;
  const idErro = `${idEntrada}-erro`;
  const descritoPor = [campo.descricao ? idAjuda : null, erro ? idErro : null].filter(Boolean).join(" ") || undefined;
  const comum = { "aria-invalid": erro ? true : undefined, "aria-describedby": descritoPor };
  const textoDica = dica(campo);

  const rotulo = (
    <>
      {campo.rotulo}
      {campo.obrigatorio && (
        <span className="text-red-700" aria-hidden>
          {" "}
          *
        </span>
      )}
    </>
  );

  const ajuda =
    campo.descricao || textoDica ? (
      <p id={idAjuda} className="mt-1 text-xs text-stone-500">
        {campo.descricao} {textoDica && <span className="text-stone-400">{textoDica}</span>}
      </p>
    ) : null;

  const rodape = (
    <>
      <MensagemErro id={idErro}>{erro}</MensagemErro>
      {alerta && <p className="mt-1 rounded bg-amber-50 px-2 py-1 text-sm text-amber-800">IA: {alerta}</p>}
    </>
  );

  if (campo.tipo === "multipla") {
    return (
      <fieldset aria-describedby={descritoPor}>
        <legend className="text-sm font-medium text-stone-800">{rotulo}</legend>
        {ajuda}
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {campo.opcoes.map((opcao) => (
            <label key={opcao.valor} className="flex items-center gap-2 text-sm text-stone-800">
              <input type="checkbox" value={opcao.valor} className="size-4 accent-marca" {...register(campo.id)} />
              {opcao.rotulo}
            </label>
          ))}
        </div>
        {rodape}
      </fieldset>
    );
  }

  let entrada: React.ReactNode;
  switch (campo.tipo) {
    case "texto": {
      const longo = (campo.max ?? 0) > 150;
      entrada = longo ? (
        <textarea id={idEntrada} rows={4} className={classeEntrada} {...comum} {...register(campo.id)} />
      ) : (
        <input id={idEntrada} type="text" className={classeEntrada} {...comum} {...register(campo.id)} />
      );
      break;
    }
    case "numero":
      entrada = (
        <input
          id={idEntrada}
          type="number"
          step="any"
          inputMode="decimal"
          min={campo.min}
          max={campo.max}
          className={classeEntrada}
          {...comum}
          {...register(campo.id)}
        />
      );
      break;
    case "data":
      entrada = (
        <input id={idEntrada} type="date" min={campo.min} max={campo.max} className={classeEntrada} {...comum} {...register(campo.id)} />
      );
      break;
    case "selecao":
      entrada = (
        <select id={idEntrada} className={classeEntrada} {...comum} {...register(campo.id)}>
          <option value="">Selecione</option>
          {campo.opcoes.map((opcao) => (
            <option key={opcao.valor} value={opcao.valor}>
              {opcao.rotulo}
            </option>
          ))}
        </select>
      );
      break;
    case "upload":
      entrada = (
        <Controller
          name={campo.id}
          control={control}
          render={({ field }) => {
            const arquivo = field.value as Arquivo | null;
            return (
              <>
                <input
                  id={idEntrada}
                  type="file"
                  accept={campo.extensoes.join(",") || undefined}
                  className="block w-full text-sm text-stone-700 file:mr-3 file:rounded-md file:border-0 file:bg-marca-suave file:px-3 file:py-2 file:text-sm file:font-medium file:text-marca"
                  {...comum}
                  name={field.name}
                  ref={field.ref}
                  onBlur={field.onBlur}
                  onChange={(evento) => {
                    const file = evento.target.files?.[0];
                    // só os metadados entram no payload; o conteúdo do arquivo fica no navegador
                    field.onChange(file ? { nome: file.name, tamanho: file.size, tipo: file.type } : null);
                  }}
                />
                {arquivo && (
                  <p className="mt-1 text-xs text-stone-500">
                    {arquivo.nome}, {Math.ceil(arquivo.tamanho / 1024)} KB
                  </p>
                )}
              </>
            );
          }}
        />
      );
      break;
  }

  return (
    <div>
      <label htmlFor={idEntrada} className="text-sm font-medium text-stone-800">
        {rotulo}
      </label>
      {ajuda}
      <div className="mt-2">{entrada}</div>
      {rodape}
    </div>
  );
}
