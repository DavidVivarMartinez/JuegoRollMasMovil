import { useEffect, useRef, useState, type FormEvent } from "react";
import type { MasterNote } from "../lib/types";
import Icon from "./Icon";

/** Quién escribe desde este dispositivo: se guarda en el propio dispositivo. */
export const ALIAS_KEY = "eclipse.masterAlias";
export const ALIASES = ["TÉCNICO", "NARRADOR"];

/** Las señales de la hoja de coordinación, para mandarlas con un toque. */
const QUICK = [
  "Siguiente escena lista",
  "Corto aquí: pon la bisagra",
  "Necesito dos minutos más",
  "Ha vencido el acelerador: empuja",
  "Voy a inventar algo, ¿vale?",
  "Sí",
  "No",
];

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

/**
 * Canal de notas entre los dos másteres (técnico y narrador). Los jugadores y la pantalla no lo ven.
 * Cada dispositivo elige quién es; las notas del otro llegan también como aviso en el panel.
 */
export default function MasterChat({
  notes,
  alias,
  onAlias,
  onSend,
  onClose,
}: {
  notes: MasterNote[];
  alias: string;
  onAlias: (alias: string) => void;
  onSend: (text: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [notes.length]);

  const send = async (value: string) => {
    const t = value.trim();
    if (!t || !alias || busy) return;
    setBusy(true);
    const ok = await onSend(t);
    setBusy(false);
    if (ok && value === text) setText("");
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(text);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-term-bg text-term-green" data-role="master-chat">
      <header className="safe-top shrink-0 border-b border-term-line">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 shrink-0 items-center rounded border border-term-line px-3 text-term-dim"
          >
            <span className="text-[11px] tracking-widest">← VOLVER</span>
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] tracking-[0.3em] text-term-dim">LOS JUGADORES NO LO VEN</div>
            <div className="truncate text-base font-bold leading-tight">CANAL DE MÁSTERES</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-2.5">
          <span className="text-[10px] tracking-widest text-term-dim">ESTE DISPOSITIVO ES</span>
          {ALIASES.map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={alias === a}
              onClick={() => onAlias(a)}
              className={`min-h-[34px] rounded border px-2.5 ${
                alias === a ? "border-term-green bg-term-green/15 text-term-green" : "border-term-line text-term-dim"
              }`}
            >
              <span className="text-[10px] tracking-widest">{a}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4 lg:mx-auto lg:w-full lg:max-w-2xl">
        {notes.length === 0 && (
          <p className="text-[12px] leading-snug text-term-dim">
            Aún no hay notas. Lo que escribáis aquí solo lo veis los másteres, en este panel y como aviso.
          </p>
        )}
        {notes.map((n) => {
          const mine = n.author === alias;
          return (
            <div key={n.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded border px-3 py-2 ${
                  mine ? "border-term-line bg-term-panel" : "border-term-amber/70 bg-term-amber/10"
                }`}
              >
                <div className={`text-[9px] tracking-widest ${mine ? "text-term-dim" : "text-term-amber"}`}>
                  {n.author} · {hhmm(n.createdAt)}
                </div>
                <div className="mt-0.5 whitespace-pre-wrap text-[14px] leading-snug">{n.text}</div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>

      <div className="safe-bottom shrink-0 border-t border-term-line p-3 lg:mx-auto lg:w-full lg:max-w-2xl">
        {!alias ? (
          <p className="text-[12px] text-term-amber">Elige arriba quién eres en este dispositivo para poder escribir.</p>
        ) : (
          <>
            <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
              {QUICK.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={busy}
                  onClick={() => void send(q)}
                  className="min-h-[36px] shrink-0 rounded border border-term-line px-2.5 text-term-green/90 disabled:opacity-40"
                >
                  <span className="text-[11px]">{q}</span>
                </button>
              ))}
            </div>
            <form onSubmit={onSubmit} className="flex gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={500}
                placeholder="Escribe al otro máster…"
                aria-label="Nota para el otro máster"
                className="min-h-[44px] min-w-0 flex-1 rounded border border-term-line bg-term-panel px-3 text-[14px] text-term-green outline-none placeholder:text-term-faint focus:border-term-green"
              />
              <button
                type="submit"
                disabled={busy || !text.trim()}
                className="min-h-[44px] shrink-0 rounded border border-term-green bg-term-green/10 px-4 disabled:opacity-40"
              >
                <span className="text-[11px] tracking-widest">ENVIAR</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

/** Botón del canal de másteres, con las notas sin leer del otro. */
export function ChatButton({ unread, onClick }: { unread: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Canal de másteres"
      title="Canal de másteres"
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded border border-term-line text-term-dim active:bg-white/10"
    >
      <Icon name="comms" className="h-5 w-5" />
      {unread > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-term-amber px-1 text-term-bg">
          <span className="text-[10px] font-bold">{unread}</span>
        </span>
      )}
    </button>
  );
}
