import type { ButtonHTMLAttributes } from "react";

const VARIANTES = {
  primario: "bg-marca text-white hover:bg-marca-escura disabled:bg-stone-400",
  secundario: "border border-stone-300 bg-white text-stone-800 hover:border-marca hover:text-marca disabled:text-stone-400",
  discreto: "text-stone-600 hover:bg-stone-100 hover:text-stone-900 disabled:text-stone-300",
};

export function Botao({
  variante = "primario",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: keyof typeof VARIANTES }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed ${VARIANTES[variante]} ${className}`}
      {...props}
    />
  );
}

export const classeEntrada =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-marca focus:outline-none aria-[invalid=true]:border-red-600";

export function Cartao({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <section className={`rounded-lg border border-stone-200 bg-white p-5 shadow-sm ${className}`}>{children}</section>;
}

export function MensagemErro({ id, children }: { id?: string; children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="mt-1 text-sm text-red-700">
      {children}
    </p>
  );
}
