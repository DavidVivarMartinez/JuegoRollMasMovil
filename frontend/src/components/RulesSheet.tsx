import { useState } from "react";
import { MASTER_RULES, PANIC_TABLE, PLAYER_RULES, type RuleBlock } from "../lib/rules";

/** Resumen de reglas a pantalla completa: el de los jugadores o el del máster (con la tabla de pánico y su tirada). */
export default function RulesSheet({ audience, onClose }: { audience: "player" | "master"; onClose: () => void }) {
  const sections = audience === "master" ? MASTER_RULES : PLAYER_RULES;
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-term-bg text-term-green">
      <header className="safe-top shrink-0 border-b border-term-line">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 shrink-0 items-center rounded border border-term-line px-3 text-[11px] tracking-widest text-term-dim"
          >
            ← VOLVER
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] tracking-[0.3em] text-term-dim">{audience === "master" ? "PARA EL MÁSTER" : "PARA LA TRIPULACIÓN"}</div>
            <div className="truncate text-base font-bold leading-tight">REGLAS DE JUEGO</div>
          </div>
        </div>
      </header>
      <div className="safe-bottom min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 lg:mx-auto lg:w-full lg:max-w-2xl">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="mb-2 text-[10px] tracking-[0.3em] text-term-dim">{s.title}</h2>
            <div className="space-y-2">
              {s.blocks.map((b, i) => (
                <Block key={i} block={b} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function Block({ block }: { block: RuleBlock }) {
  switch (block.kind) {
    case "p":
      return <p className="text-[13px] leading-relaxed text-term-green/90">{block.text}</p>;
    case "list":
      return (
        <ul className="space-y-1.5">
          {block.items.map((t) => (
            <li key={t} className="flex gap-2 text-[13px] leading-snug text-term-green/90">
              <span className="text-term-dim">·</span>
              <span>{t}</span>
            </li>
          ))}
        </ul>
      );
    case "table":
      return <Table head={block.head} rows={block.rows} />;
    case "panic":
      return <PanicTable />;
  }
}

function Table({ head, rows, mark }: { head: [string, string]; rows: [string, string][]; mark?: string | null }) {
  return (
    <div className="overflow-hidden rounded border border-term-line">
      <div className="grid grid-cols-[minmax(84px,36%)_1fr] bg-term-panel text-[10px] tracking-widest text-term-dim">
        <div className="px-2 py-1.5">{head[0].toUpperCase()}</div>
        <div className="px-2 py-1.5">{head[1].toUpperCase()}</div>
      </div>
      {rows.map(([a, b]) => (
        <div
          key={a}
          className={`grid grid-cols-[minmax(84px,36%)_1fr] border-t border-term-line/70 text-[12px] leading-snug ${
            mark === a ? "bg-term-amber/15 text-term-amber" : ""
          }`}
        >
          <div className="px-2 py-1.5 font-bold">{a}</div>
          <div className="px-2 py-1.5 text-term-green/90">{b}</div>
        </div>
      ))}
    </div>
  );
}

/** Tabla de pánico con su tirada: marca la fila que sale. */
function PanicTable() {
  const [roll, setRoll] = useState<number | null>(null);
  return (
    <div className="space-y-2">
      <Table head={["1D6", "Qué hace"]} rows={PANIC_TABLE} mark={roll === null ? null : String(roll)} />
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setRoll(1 + Math.floor(Math.random() * 6))}
          className="min-h-[42px] rounded border border-term-amber px-4 text-[11px] tracking-widest text-term-amber"
        >
          TIRAR 1D6
        </button>
        {roll !== null && <span className="font-mono text-2xl text-term-amber">{roll}</span>}
      </div>
    </div>
  );
}
