import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { ItemInput } from "../lib/api";
import { ensureScene } from "../lib/display";
import {
  ACT3_MISSIONS,
  CARRIER_STEPS,
  COUNTDOWN_SHORTCUTS,
  delayEffects,
  GUIDE,
  oxygenMinutes,
  type GuideAct,
  type GuideScene,
} from "../lib/guide";
import { bySurname, byMinutes, CLIPS, clipFor, fillMinutes, hasAudio, minutesOf, playLocal } from "../lib/audio";
import { BANK_BY_CODE, MESSAGE_BANK, SENDER_FOR_KIND, fillSurname, surnameOf, type BankMessage } from "../lib/messageBank";
import type {
  DisplayState,
  FileStatus,
  GameFile,
  Item,
  MessageType,
  Mission,
  MissionStatus,
  PlayerOverview,
  Zone,
} from "../lib/types";
import { clockElapsedMs, formatClock, useNow, VARIANT_LABEL, ZONE_ASPECT } from "../lib/zones";
import { Badge, Chip } from "./ContentManagers";
import { ZoneItemRow } from "./TableControl";
import { crewLabel } from "../lib/crew";
import { ChatButton } from "./MasterChat";
import QuickRefSheet from "./QuickRefSheet";
import RulesSheet from "./RulesSheet";
import Icon from "./Icon";

/** Estado de la guía en este dispositivo: acto, temporizador del acto, retraso acumulado y lo ya hecho. */
interface GuideState {
  act: number;
  /** si el temporizador corre, desde cuándo (Date.now) */
  runningSince: number | null;
  /** milisegundos acumulados mientras estuvo parado */
  accumMs: number;
  /** retraso de los actos ya cerrados */
  delayPastMs: number;
  done: Record<string, boolean>;
  sent: Record<string, boolean>;
  carrierId: string | null;
  /** siguiente paso del portador (índice en CARRIER_STEPS) */
  carrierNext: number;
}

const STORAGE_KEY = "eclipse.guia.v1";
const EMPTY: GuideState = { act: 1, runningSince: null, accumMs: 0, delayPastMs: 0, done: {}, sent: {}, carrierId: null, carrierNext: 0 };

function loadState(): GuideState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<GuideState>) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function saveState(s: GuideState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // sin almacenamiento (modo privado): la guía funciona igual, solo no se recuerda al recargar
  }
}

function mmss(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export interface SendInput {
  recipientId: string | null;
  senderLabel: string;
  text: string;
  type: MessageType;
  /** grabación para el móvil del destinatario */
  audio?: string | null;
}

/**
 * Guía del máster: el guion en el móvil. Temporizador del acto con su retraso, aviso de lo que toca según el tiempo
 * (aceleradores, último recurso, siguiente escena ancla), escenas con su escenario para la TV, sus documentos,
 * sus objetos y sus mensajes, el portador paso a paso y el banco de mensajes completo.
 */
export default function MasterGuide({
  players,
  files,
  missions,
  items,
  zones,
  display,
  clockOffset,
  onDisplayChange,
  onClock,
  onAssignItem,
  onSetState,
  onUpdateFile,
  onUpdateMission,
  onSend,
  onCountdown,
  onResetSession,
  onClose,
  onOpenChat,
  chatUnread = 0,
}: {
  players: PlayerOverview[];
  files: GameFile[];
  missions: Mission[];
  items: Item[];
  zones: Zone[];
  display: DisplayState | null;
  clockOffset: number;
  onDisplayChange: (next: DisplayState, immediate?: boolean) => void;
  onClock: (action: "START" | "PAUSE" | "RESET") => void;
  onAssignItem: (input: ItemInput) => void;
  onSetState: (playerId: string, patch: { infection?: number; fakeBiometrics?: boolean }) => void;
  onUpdateFile: (id: number, patch: { status?: FileStatus }) => void;
  onUpdateMission: (id: number, patch: { status?: MissionStatus }) => void;
  onSend: (input: SendInput) => Promise<boolean>;
  /** lanza la cuenta atrás común (TV y móviles) */
  onCountdown: (label: string, seconds: number) => void;
  /** reinicia la partida en el servidor; devuelve si salió bien */
  onResetSession: () => Promise<boolean>;
  onClose: () => void;
  /** abre el canal de notas entre másteres */
  onOpenChat?: () => void;
  chatUnread?: number;
}) {
  const [st, setSt] = useState<GuideState>(loadState);
  const [composer, setComposer] = useState<BankMessage | null>(null);
  const [bankFilter, setBankFilter] = useState<"ALL" | BankMessage["kind"]>("MTZ");
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmGame, setConfirmGame] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showRef, setShowRef] = useState(false);
  const [resetting, setResetting] = useState(false);
  const now = useNow(1000);

  useEffect(() => saveState(st), [st]);
  useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmReset]);
  useEffect(() => {
    if (!confirmGame) return;
    const t = window.setTimeout(() => setConfirmGame(false), 5000);
    return () => window.clearTimeout(t);
  }, [confirmGame]);

  const resetGame = async () => {
    if (!confirmGame) {
      setConfirmGame(true);
      return;
    }
    setConfirmGame(false);
    setResetting(true);
    // la guía también vuelve al acto 1; las pantallas recargan solas al llegar el aviso del servidor
    saveState(EMPTY);
    setSt(EMPTY);
    const ok = await onResetSession();
    if (!ok) setResetting(false);
  };

  const act: GuideAct = GUIDE[Math.min(GUIDE.length, Math.max(1, st.act)) - 1];
  const elapsedMs = st.accumMs + (st.runningSince ? now - st.runningSince : 0);
  const elapsedMin = elapsedMs / 60000;
  const plannedMs = act.minutes * 60000;
  const overMs = Math.max(0, elapsedMs - plannedMs);
  const delayMin = Math.floor((st.delayPastMs + overMs) / 60000);
  const summaries = useMemo(() => players.map((p) => p.player), [players]);
  const carrier = players.find((p) => p.player.id === st.carrierId) ?? null;

  const patch = (p: Partial<GuideState>) => setSt((s) => ({ ...s, ...p }));
  const toggleDone = (key: string) => setSt((s) => ({ ...s, done: { ...s.done, [key]: !s.done[key] } }));

  // ---- temporizador del acto
  const startAct = () => patch({ runningSince: Date.now() });
  const pauseAct = () => patch({ runningSince: null, accumMs: elapsedMs });
  const resetAct = () => patch({ runningSince: null, accumMs: 0 });
  const goAct = (n: number) => {
    if (n === st.act) return;
    // al pasar al siguiente acto, lo que se pasó del tiempo previsto queda como retraso
    const extra = n > st.act ? overMs : 0;
    patch({ act: n, runningSince: null, accumMs: 0, delayPastMs: st.delayPastMs + extra });
  };

  // ---- acciones
  const zoneName = (id: string) => zones.find((z) => z.id === id)?.name ?? id;
  const onTv = (zone: string, variant = "normal") =>
    display?.scene === `ZONE:${zone}` && (display.variant ?? "normal") === variant;
  const putOnTv = (zone: string, variant = "normal") => {
    if (!display) return;
    const key = `ZONE:${zone}`;
    onDisplayChange(ensureScene({ ...display, scene: key, variant }, key, summaries, ZONE_ASPECT), true);
  };
  /** Manda una grabación a la TV: suena en el altavoz de la mesa. */
  const playOnTv = (clip: string) => {
    if (!display) return;
    onDisplayChange({ ...display, audio: { clip, nonce: Date.now() } }, true);
  };
  const blackoutOn = display?.overlay?.type === "BLACKOUT";
  const toggleBlackout = () => {
    if (!display) return;
    onDisplayChange({ ...display, overlay: { type: blackoutOn ? "NONE" : "BLACKOUT", title: null, text: null } }, true);
  };
  const fileByCode = (code: string) => files.find((f) => f.code === code) ?? null;
  const missionByCode = (code: string) => missions.find((m) => m.code === code) ?? null;
  const activateMissions = (codes: string[]) => {
    codes.forEach((c) => {
      const m = missionByCode(c);
      if (m && m.status === "HIDDEN") onUpdateMission(m.id, { status: "ACTIVE" });
    });
  };
  // cada 10 minutos de retraso suman un 5 % a la gestación
  const delayBonus = Math.floor(delayMin / 10) * 5;
  const applyCarrierStep = async (index: number) => {
    const step = CARRIER_STEPS[index];
    if (!carrier || !step) return;
    const infection = Math.min(100, Math.max(carrier.state.infection, step.pct + delayBonus));
    onSetState(carrier.player.id, { infection, ...(step.fakeBiometrics ? { fakeBiometrics: true } : {}) });
    setSt((s) => ({ ...s, carrierNext: Math.max(s.carrierNext, index + 1) }));
    const msg = BANK_BY_CODE[step.message];
    if (msg) {
      const ok = await onSend({ recipientId: carrier.player.id, senderLabel: SENDER_FOR_KIND.PRV, text: msg.text, type: "TEXT" });
      if (ok) setSt((s) => ({ ...s, sent: { ...s.sent, [msg.code]: true } }));
    }
  };

  // ---- consejo según el tiempo
  const anchors = act.scenes.filter((s) => s.anchor);
  const nextAnchor = anchors.find((s) => !st.done[s.id]) ?? null;
  const dueAccel = act.accelerators.filter((a) => a.minute <= elapsedMin && !st.done[`${act.n}-acc-${a.minute}`]);
  const upcoming = act.accelerators.find((a) => a.minute > elapsedMin);
  const lastResortKey = `${act.n}-last`;
  let advice: { tone: "red" | "amber" | "green"; title: string; text: string };
  if (act.lastResort && elapsedMin >= act.minutes + 10 && !st.done[lastResortKey] && nextAnchor) {
    advice = { tone: "red", title: "ÚLTIMO RECURSO", text: act.lastResort };
  } else if (dueAccel.length > 0) {
    advice = { tone: "amber", title: `ACELERADOR · MINUTO ${dueAccel[0].minute}`, text: dueAccel[0].text };
  } else if (elapsedMin >= act.minutes) {
    advice = nextAnchor
      ? { tone: "amber", title: "TIEMPO DEL ACTO CUMPLIDO", text: `Corta lo que estén haciendo y pasa a ${nextAnchor.code} · ${nextAnchor.title}.` }
      : { tone: "amber", title: "TIEMPO DEL ACTO CUMPLIDO", text: `Cierra la escena y pasa al acto ${act.n + 1}.` };
  } else if (!nextAnchor) {
    advice = { tone: "green", title: "ANCLAS HECHAS", text: act.n < GUIDE.length ? `Cuando quieras, pasa al acto ${act.n + 1}.` : "Epílogo: lo que hayan conseguido decide el final." };
  } else {
    const nextIn = upcoming ? ` Próximo acelerador en ${Math.ceil(upcoming.minute - elapsedMin)} min.` : "";
    advice = { tone: "green", title: "SIGUIENTE ESCENA ANCLA", text: `${nextAnchor.code} · ${nextAnchor.title}.${nextIn}` };
  }
  const adviceCls =
    advice.tone === "red"
      ? "border-term-red text-term-red shadow-[0_0_18px_rgba(255,77,77,0.25)]"
      : advice.tone === "amber"
        ? "border-term-amber text-term-amber"
        : "border-term-green/70 text-term-green";

  const sessionClock = display?.clock ?? null;
  const sessionRunning = !!sessionClock?.runningSince;
  const nextCarrier = carrier && st.carrierNext < CARRIER_STEPS.length ? st.carrierNext : -1;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-term-bg text-term-green">
      <header className="safe-top shrink-0 border-b border-term-line">
        <div className="flex items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={onClose} className="flex h-11 shrink-0 items-center rounded border border-term-line px-3 text-[11px] tracking-widest text-term-dim">
            ← PANEL
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] tracking-[0.3em] text-term-dim">GUÍA DEL MÁSTER</div>
            <div className="text-base font-bold leading-tight">
              ACTO {act.n} · {act.title.toUpperCase()}
            </div>
          </div>
          {onOpenChat && <ChatButton unread={chatUnread} onClick={onOpenChat} />}
          <button
            type="button"
            onClick={() => setShowRef(true)}
            aria-label="Consulta rápida"
            title="Consulta rápida"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-term-line text-term-dim active:bg-white/10"
          >
            <Icon name="lookup" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            aria-label="Reglas"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-term-line text-term-dim active:bg-white/10"
          >
            <Icon name="rules" className="h-5 w-5" />
          </button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto px-4 pb-2.5">
          {GUIDE.map((a) => (
            <Chip key={a.n} small active={a.n === act.n} onClick={() => goAct(a.n)}>
              ACTO {a.n}
            </Chip>
          ))}
        </div>
      </header>

      <div className="safe-bottom min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 lg:mx-auto lg:w-full lg:max-w-3xl">
        <p className="text-[12px] leading-relaxed text-term-green/80">{act.goal}</p>

        {/* tiempo */}
        <Block title="TIEMPO">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[9px] tracking-[0.3em] text-term-dim">ACTO {act.n}</div>
              <div className={`font-mono text-3xl tabular-nums ${overMs > 0 ? "text-term-amber" : "text-term-green"}`}>
                {mmss(elapsedMs)}
                <span className="text-base text-term-dim"> / {mmss(plannedMs)}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] tracking-[0.3em] text-term-dim">SESIÓN (TV)</div>
              <div className={`font-mono text-lg tabular-nums ${sessionRunning ? "text-term-green" : "text-term-dim"}`}>
                {formatClock(clockElapsedMs(sessionClock, now + clockOffset))}
              </div>
            </div>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded bg-term-line/60">
            <div
              className={`h-full ${overMs > 0 ? "bg-term-amber" : "bg-term-green"}`}
              style={{ width: `${Math.min(100, (elapsedMs / plannedMs) * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Chip small active={!!st.runningSince} onClick={() => (st.runningSince ? pauseAct() : startAct())}>
              {st.runningSince ? "PAUSAR ACTO" : "EMPEZAR ACTO"}
            </Chip>
            <Chip small active={false} tone="dim" onClick={resetAct}>
              ACTO A CERO
            </Chip>
            <Chip small active={sessionRunning} onClick={() => onClock(sessionRunning ? "PAUSE" : "START")}>
              {sessionRunning ? "PAUSAR SESIÓN" : "EMPEZAR SESIÓN"}
            </Chip>
            {act.n < GUIDE.length && (
              <Chip small active={false} tone="cyan" onClick={() => goAct(act.n + 1)}>
                SIGUIENTE ACTO →
              </Chip>
            )}
          </div>
          <div className="mt-2 text-[11px] text-term-dim">
            RETRASO ACUMULADO: <span className={delayMin > 0 ? "text-term-amber" : ""}>{delayMin} MIN</span>
          </div>
          {delayEffects(delayMin).map((e) => (
            <div key={e} className="text-[11px] text-term-amber">
              · {e}
            </div>
          ))}
        </Block>

        {/* consejo */}
        <div className={`rounded border bg-term-panel px-3 py-2.5 ${adviceCls}`}>
          <div className="text-[10px] tracking-[0.3em]">{advice.title}</div>
          <div className="mt-1 text-sm leading-snug text-term-green">{advice.text}</div>
          {advice.tone === "red" && (
            <button type="button" onClick={() => toggleDone(lastResortKey)} className="mt-2 rounded border border-term-red px-2 py-1 text-[10px] tracking-widest">
              HECHO
            </button>
          )}
        </div>

        {/* portador */}
        <Block title="PORTADOR">
          <select
            value={st.carrierId ?? ""}
            onChange={(e) => patch({ carrierId: e.target.value || null, carrierNext: 0 })}
            className="min-h-[40px] w-full rounded border border-term-line bg-term-bg px-2 text-[12px] tracking-widest text-term-green"
          >
            <option value="">ELIGE AL PORTADOR (UNO DE LOS VETERANOS)</option>
            {players.map((p) => (
              <option key={p.player.id} value={p.player.id}>
                {crewLabel(p.player)}
              </option>
            ))}
          </select>
          {carrier && (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-term-dim">GESTACIÓN</span>
                <span className="font-mono text-lg text-term-red">{carrier.state.infection} %</span>
                {carrier.state.infection > 75 && <Badge tone="red">YA NO SE PUEDE OPERAR</Badge>}
                <Badge tone={carrier.state.fakeBiometrics ? "amber" : "dim"}>
                  {carrier.state.fakeBiometrics ? "BIOMETRÍA FALSA" : "BIOMETRÍA REAL"}
                </Badge>
                <button
                  type="button"
                  onClick={() => onSetState(carrier.player.id, { fakeBiometrics: !carrier.state.fakeBiometrics })}
                  className="rounded border border-term-line px-2 py-1 text-[10px] tracking-widest text-term-dim"
                >
                  {carrier.state.fakeBiometrics ? "QUITAR (MATRIZ APAGADA)" : "ACTIVAR"}
                </button>
              </div>
              {nextCarrier >= 0 && (
                <button
                  type="button"
                  onClick={() => void applyCarrierStep(nextCarrier)}
                  className="mt-2 w-full rounded border border-term-red px-3 py-2 text-left text-[11px] tracking-widest text-term-red"
                >
                  SUBIR A {Math.min(100, CARRIER_STEPS[nextCarrier].pct + delayBonus)} % Y MANDAR {CARRIER_STEPS[nextCarrier].message}
                  <div className="mt-0.5 text-[10px] normal-case tracking-normal text-term-green/70">{CARRIER_STEPS[nextCarrier].when}</div>
                </button>
              )}
              {delayBonus > 0 && (
                <p className="mt-1 text-[10px] text-term-amber">El porcentaje ya incluye +{delayBonus} % por el retraso.</p>
              )}
              {nextCarrier < 0 && <p className="mt-1 text-[11px] text-term-dim">Ya no quedan pasos.</p>}
            </>
          )}
        </Block>

        {/* escenas */}
        <Block title={`ESCENAS DEL ACTO ${act.n}`}>
          <div className="space-y-2">
            {act.scenes.map((s) => (
              <SceneCard
                key={s.id}
                scene={s}
                open={!st.done[s.id] && (s === nextAnchor || !s.anchor)}
                done={!!st.done[s.id]}
                onToggleDone={() => toggleDone(s.id)}
                zone={zones.find((z) => z.id === s.zone) ?? null}
                zoneName={s.zone ? zoneName(s.zone) : ""}
                onTv={s.zone ? onTv(s.zone, s.variant) : false}
                onPutTv={() => s.zone && putOnTv(s.zone, s.variant)}
                isLightOnTv={(v) => !!s.zone && onTv(s.zone, v)}
                onLight={(v) => s.zone && putOnTv(s.zone, v)}
                blackoutOn={blackoutOn}
                onBlackout={toggleBlackout}
                fileByCode={fileByCode}
                onUnlock={(f) => onUpdateFile(f.id, { status: "UNLOCKED" })}
                onPlayAudio={playOnTv}
                missionsPending={(s.missions ?? []).some((c) => missionByCode(c)?.status === "HIDDEN")}
                onActivateMissions={() => activateMissions(s.missions ?? (s.code === "A1" && act.n === 3 ? ACT3_MISSIONS : []))}
                sent={st.sent}
                onMessage={(code) => BANK_BY_CODE[code] && setComposer(BANK_BY_CODE[code])}
                carrierStep={s.carrier}
                carrierDone={s.carrier !== undefined && s.carrier < st.carrierNext}
                carrierReady={!!carrier}
                onCarrier={() => s.carrier !== undefined && void applyCarrierStep(s.carrier)}
                players={players}
                items={items}
                onAssignItem={onAssignItem}
                countdowns={countdownOptions(s, delayMin)}
                onCountdown={onCountdown}
              />
            ))}
          </div>
        </Block>

        {/* aceleradores */}
        {(act.accelerators.length > 0 || act.lastResort) && (
          <Block title="ACELERADORES">
            <ul className="space-y-1.5">
              {act.accelerators.map((a) => {
                const key = `${act.n}-acc-${a.minute}`;
                const due = a.minute <= elapsedMin;
                const done = !!st.done[key];
                return (
                  <li key={key} className={`rounded border px-2 py-1.5 ${done ? "border-term-line text-term-dim" : due ? "border-term-amber" : "border-term-line"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className={`text-[12px] leading-snug ${done ? "line-through" : ""}`}>
                        <span className={due && !done ? "text-term-amber" : "text-term-dim"}>MIN {a.minute} · </span>
                        {a.text}
                      </div>
                      <button type="button" onClick={() => toggleDone(key)} className="shrink-0 rounded border border-term-line px-2 py-1 text-[10px] tracking-widest text-term-dim">
                        {done ? "DESHACER" : "HECHO"}
                      </button>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {(a.messages ?? []).map((c) => (
                        <MsgChip key={c} code={c} sent={!!st.sent[c]} onClick={() => BANK_BY_CODE[c] && setComposer(BANK_BY_CODE[c])} />
                      ))}
                      {a.zone && (
                        <Chip small active={onTv(a.zone, a.variant)} tone="cyan" onClick={() => putOnTv(a.zone!, a.variant)}>
                          TV: {zoneName(a.zone).toUpperCase()}
                          {a.variant ? ` · ${VARIANT_LABEL[a.variant] ?? a.variant}` : ""}
                        </Chip>
                      )}
                    </div>
                  </li>
                );
              })}
              {act.lastResort && (
                <li className="rounded border border-term-red/60 px-2 py-1.5 text-[12px] leading-snug">
                  <span className="text-term-red">ÚLTIMO RECURSO (MIN {act.minutes + 10}) · </span>
                  {act.lastResort}
                </li>
              )}
            </ul>
          </Block>
        )}

        {/* banco de mensajes */}
        <Block title="BANCO DE MENSAJES">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {(["MTZ", "PRV", "MEM", "ALL"] as const).map((k) => (
              <Chip key={k} small active={bankFilter === k} onClick={() => setBankFilter(k)}>
                {k === "ALL" ? "TODOS" : k}
              </Chip>
            ))}
          </div>
          <ul className="space-y-1">
            {MESSAGE_BANK.filter((m) => bankFilter === "ALL" || m.kind === bankFilter).map((m) => (
              <li key={m.code}>
                <button
                  type="button"
                  onClick={() => setComposer(m)}
                  className="w-full rounded border border-term-line/70 px-2 py-1.5 text-left active:bg-white/5"
                >
                  <div className="flex items-center gap-2 text-[10px] tracking-widest">
                    <span className={st.sent[m.code] ? "text-term-dim" : "text-term-green"}>
                      {st.sent[m.code] ? "✓ " : ""}
                      {m.code}
                    </span>
                    <span className="truncate text-term-dim">{m.moment}</span>
                    {m.mode === "VOZ" && <Badge tone="amber">VOZ</Badge>}
                    {hasAudio(m.code) && <Badge tone="cyan">AUDIO</Badge>}
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-term-green/85">{m.text}</div>
                </button>
              </li>
            ))}
          </ul>
        </Block>

        {/* grabaciones que no son mensajes del banco */}
        <Block title="OTRAS GRABACIONES">
          <ul className="space-y-1.5">
            {EXTRA_CLIPS.filter((c) => c.clip in CLIPS).map((c) => (
              <li key={c.clip} className="flex items-center gap-2 rounded border border-term-line/70 px-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] tracking-widest text-term-cyan">
                    {c.clip} · {Math.round(CLIPS[c.clip].seconds)} S
                  </div>
                  <div className="text-[12px] leading-snug text-term-green/85">{c.what}</div>
                </div>
                <button
                  type="button"
                  onClick={() => playOnTv(c.clip)}
                  aria-label={`Sonar ${c.clip} en la TV`}
                  className="min-h-[36px] shrink-0 rounded border border-term-cyan px-2 text-[10px] tracking-widest text-term-cyan"
                >
                  ▶ TV
                </button>
                <button
                  type="button"
                  onClick={() => void playLocal(c.clip)}
                  aria-label={`Escuchar ${c.clip} aquí`}
                  className="min-h-[36px] shrink-0 rounded border border-term-line px-2 text-[10px] tracking-widest text-term-dim"
                >
                  ▶ AQUÍ
                </button>
              </li>
            ))}
          </ul>
        </Block>

        {/* reinicio */}
        <Block title="ANTES DE LA PARTIDA DE VERDAD">
          <p className="mb-2 text-[11px] leading-snug text-term-green/70">
            Vuelve la guía al acto 1 en este móvil: tiempos, escenas hechas, mensajes marcados y portador. No toca nada del servidor.
          </p>
          <button
            type="button"
            onClick={() => {
              if (confirmReset) {
                setSt(EMPTY);
                setConfirmReset(false);
              } else {
                setConfirmReset(true);
              }
            }}
            className={`min-h-[42px] w-full rounded border px-3 text-[11px] tracking-widest ${
              confirmReset ? "border-term-red bg-term-red/10 text-term-red" : "border-term-line text-term-dim"
            }`}
          >
            {confirmReset ? "¿SEGURO? TOCA OTRA VEZ" : "REINICIAR GUÍA"}
          </button>
          <p className="mb-2 mt-4 text-[11px] leading-snug text-term-green/70">
            Reiniciar la partida borra mensajes, registro, gestación, inventarios y documentos desbloqueados, carga el
            contenido del guion y vuelve la guía al acto 1. Los móviles y la TV recargan solos. Los códigos de acceso no
            cambian.
          </p>
          <button
            type="button"
            disabled={resetting}
            onClick={() => void resetGame()}
            className={`min-h-[42px] w-full rounded border px-3 text-[11px] tracking-widest disabled:opacity-50 ${
              confirmGame ? "border-term-red bg-term-red/20 text-term-red" : "border-term-red/60 text-term-red"
            }`}
          >
            {resetting ? "REINICIANDO…" : confirmGame ? "¿BORRAR TODO LO JUGADO? TOCA OTRA VEZ" : "REINICIAR PARTIDA"}
          </button>
        </Block>
      </div>

      {showRules && <RulesSheet audience="master" onClose={() => setShowRules(false)} />}
      {showRef && <QuickRefSheet players={players} items={items} zones={zones} onClose={() => setShowRef(false)} />}

      {composer && (
        <Composer
          key={composer.code}
          msg={composer}
          players={players}
          carrierId={st.carrierId}
          onClose={() => setComposer(null)}
          onPlayTv={(clip) => {
            playOnTv(clip);
            setSt((s) => ({ ...s, sent: { ...s.sent, [composer.code]: true } }));
          }}
          onRead={() => {
            setSt((s) => ({ ...s, sent: { ...s.sent, [composer.code]: true } }));
            setComposer(null);
          }}
          onSend={async (input) => {
            const ok = await onSend(input);
            if (ok) {
              setSt((s) => ({ ...s, sent: { ...s.sent, [composer.code]: true } }));
              setComposer(null);
            }
          }}
        />
      )}
    </div>
  );
}

/** Grabaciones que no salen de un mensaje del banco: las señales, la tableta de Mar y el epílogo. */
const EXTRA_CLIPS = [
  { clip: "DOC-02", what: "Señal de socorro recortada (acto 1, la señal)" },
  { clip: "DOC-04", what: "Aviso automático de Erebus (acto 1, aproximación)" },
  { clip: "DOC-12", what: "Vídeo de Mar en su tableta, con «Aurora»" },
  { clip: "DOC-03", what: "Señal completa de Mar (acto 4, registros sellados)" },
  { clip: "EPI-04", what: "Epílogo «Experimento 4»: MATRIZ despierta a otra tripulación" },
];

/** Botones de cuenta atrás de una escena; el oxígeno sale ya calculado para 0, 1 o 2 bombonas con el retraso actual. */
function countdownOptions(scene: GuideScene, delayMin: number): { text: string; label: string; minutes: number }[] {
  const c = COUNTDOWN_SHORTCUTS.find((x) => x.id === scene.countdown);
  if (!c) return [];
  if (c.id === "oxigeno") {
    return [0, 1, 2].map((b) => {
      const minutes = oxygenMinutes(b, delayMin);
      return { text: `CUENTA ATRÁS · OXÍGENO · ${minutes} MIN · ${b} BOMBONA${b === 1 ? "" : "S"}`, label: c.label, minutes };
    });
  }
  return [{ text: `CUENTA ATRÁS · ${c.label} · ${c.minutes} MIN`, label: c.label, minutes: c.minutes }];
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 text-[10px] tracking-[0.3em] text-term-dim">{title}</div>
      {children}
    </section>
  );
}

function MsgChip({ code, sent, onClick }: { code: string; sent: boolean; onClick: () => void }) {
  const m = BANK_BY_CODE[code];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[34px] rounded border px-2 text-[10px] tracking-widest ${
        sent ? "border-term-line text-term-dim" : m?.mode === "VOZ" ? "border-term-amber text-term-amber" : "border-term-green/70 text-term-green"
      }`}
    >
      {sent ? "✓ " : ""}
      {code}
      {m?.mode === "VOZ" ? " · VOZ" : ""}
    </button>
  );
}

function SceneCard({
  scene,
  open: initialOpen,
  done,
  onToggleDone,
  zone,
  zoneName,
  onTv,
  onPutTv,
  isLightOnTv,
  onLight,
  blackoutOn,
  onBlackout,
  fileByCode,
  onUnlock,
  onPlayAudio,
  missionsPending,
  onActivateMissions,
  sent,
  onMessage,
  carrierStep,
  carrierDone,
  carrierReady,
  onCarrier,
  players,
  items,
  onAssignItem,
  countdowns,
  onCountdown,
}: {
  scene: GuideScene;
  open: boolean;
  done: boolean;
  onToggleDone: () => void;
  zone: Zone | null;
  zoneName: string;
  onTv: boolean;
  onPutTv: () => void;
  isLightOnTv: (variant: string) => boolean;
  onLight: (variant: string) => void;
  blackoutOn: boolean;
  onBlackout: () => void;
  fileByCode: (code: string) => GameFile | null;
  onUnlock: (f: GameFile) => void;
  onPlayAudio: (clip: string) => void;
  missionsPending: boolean;
  onActivateMissions: () => void;
  sent: Record<string, boolean>;
  onMessage: (code: string) => void;
  carrierStep?: number;
  carrierDone: boolean;
  carrierReady: boolean;
  onCarrier: () => void;
  players: PlayerOverview[];
  items: Item[];
  onAssignItem: (input: ItemInput) => void;
  countdowns: { text: string; label: string; minutes: number }[];
  onCountdown: (label: string, seconds: number) => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  const step = carrierStep !== undefined ? CARRIER_STEPS[carrierStep] : undefined;
  return (
    <div className={`rounded border ${scene.anchor ? "border-term-green/60" : "border-term-line"} ${done ? "opacity-60" : ""} bg-term-panel`}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-2.5 py-2 text-left">
        <span className={`font-mono text-sm ${scene.anchor ? "text-term-green" : "text-term-cyan"}`}>{scene.code}</span>
        <span className={`min-w-0 flex-1 truncate text-sm ${done ? "line-through" : ""}`}>{scene.title}</span>
        {scene.minutes !== undefined && <span className="text-[10px] text-term-dim">{scene.minutes} MIN</span>}
        <span className="text-term-dim">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-term-line/70 px-2.5 py-2">
          <ol className="space-y-1 text-[12px] leading-snug text-term-green/90">
            {scene.steps.map((t, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="text-term-dim">{i + 1}.</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-1.5">
            {scene.zone && (
              <Chip small active={onTv} tone="cyan" onClick={onPutTv}>
                TV: {zoneName.toUpperCase()}
                {scene.variant ? ` · ${VARIANT_LABEL[scene.variant] ?? scene.variant}` : ""}
              </Chip>
            )}
            {zone &&
              zone.variants
                .filter((v) => v !== (scene.variant ?? "normal"))
                .map((v) => (
                  <Chip key={v} small active={isLightOnTv(v)} tone="cyan" onClick={() => onLight(v)}>
                    LUZ: {VARIANT_LABEL[v] ?? v.toUpperCase()}
                  </Chip>
                ))}
            {scene.blackout && (
              <Chip small active={blackoutOn} tone="red" onClick={onBlackout}>
                {blackoutOn ? "QUITAR NEGRO DE LA TV" : "TV EN NEGRO"}
              </Chip>
            )}
            {(scene.docs ?? []).map((code) => {
              const f = fileByCode(code);
              const unlocked = f?.status === "UNLOCKED";
              return (
                <button
                  key={code}
                  type="button"
                  disabled={!f || unlocked}
                  onClick={() => f && onUnlock(f)}
                  className={`min-h-[34px] rounded border px-2 text-[10px] tracking-widest ${
                    unlocked ? "border-term-line text-term-dim" : f ? "border-term-cyan text-term-cyan" : "border-term-line text-term-faint"
                  }`}
                >
                  {unlocked ? `✓ ${code}` : f ? `DESBLOQUEAR ${code}` : `${code} (NO ESTÁ)`}
                </button>
              );
            })}
            {(scene.docs ?? [])
              .filter((code) => code in CLIPS)
              .map((code) => (
                <button
                  key={`voz-${code}`}
                  type="button"
                  onClick={() => onPlayAudio(code)}
                  aria-label={`Sonar ${code} en la TV`}
                  className="min-h-[34px] rounded border border-term-cyan px-2 text-[10px] tracking-widest text-term-cyan"
                >
                  ▶ {code} EN LA TV
                </button>
              ))}
            {missionsPending && (
              <button type="button" onClick={onActivateMissions} className="min-h-[34px] rounded border border-term-cyan px-2 text-[10px] tracking-widest text-term-cyan">
                ACTIVAR OBJETIVOS
              </button>
            )}
            {(scene.messages ?? []).map((c) => (
              <MsgChip key={c} code={c} sent={!!sent[c]} onClick={() => onMessage(c)} />
            ))}
            {countdowns.map((c) => (
              <button
                key={c.text}
                type="button"
                onClick={() => onCountdown(c.label, c.minutes * 60)}
                className="min-h-[34px] rounded border border-term-amber px-2 text-[10px] tracking-widest text-term-amber"
              >
                {c.text}
              </button>
            ))}
            {step && (
              <button
                type="button"
                disabled={!carrierReady || carrierDone}
                onClick={onCarrier}
                className={`min-h-[34px] rounded border px-2 text-[10px] tracking-widest disabled:opacity-40 ${
                  carrierDone ? "border-term-line text-term-dim" : "border-term-red text-term-red"
                }`}
              >
                {carrierDone ? "✓ " : ""}PORTADOR → {step.pct} % · {step.message}
              </button>
            )}
          </div>
          {zone && zone.items.length > 0 && (
            <ul className="space-y-1.5">
              {zone.items.map((it) => (
                <ZoneItemRow key={it.code} item={it} players={players.map((p) => p.player)} items={items} onAssign={onAssignItem} />
              ))}
            </ul>
          )}
          <button type="button" onClick={onToggleDone} className="rounded border border-term-line px-2 py-1 text-[10px] tracking-widest text-term-dim">
            {done ? "DESMARCAR" : "ESCENA HECHA"}
          </button>
        </div>
      )}
    </div>
  );
}

/** Mensaje del banco listo para mandar: destinatario, apellido y texto editables. */
function Composer({
  msg,
  players,
  carrierId,
  onClose,
  onRead,
  onSend,
  onPlayTv,
}: {
  msg: BankMessage;
  players: PlayerOverview[];
  carrierId: string | null;
  onClose: () => void;
  onRead: () => void;
  onSend: (input: SendInput) => Promise<void>;
  /** suena la grabación en la TV (y el mensaje queda marcado) */
  onPlayTv: (clip: string) => void;
}) {
  const byCode = (code: string) => players.find((p) => p.player.characterCode === code)?.player.id ?? "";
  const defaultRecipient =
    msg.to === "ALL" || msg.to === "ANY" ? "" : msg.to === "CARRIER" ? carrierId ?? "" : byCode(msg.to);
  const needsSurname = /\[apellido\]/i.test(msg.text);
  const [recipient, setRecipient] = useState(defaultRecipient);
  const surnameFor = (id: string) => surnameOf(players.find((p) => p.player.id === id)?.player.characterName);
  const [surnameOfId, setSurnameOfId] = useState(
    msg.code === "MTZ-4.04" ? carrierId ?? "" : msg.code === "MTZ-4.05" ? byCode("ENGINEER") : defaultRecipient,
  );
  const withAudio = hasAudio(msg.code);
  const minuteOptions = byMinutes(msg.code) ? minutesOf(msg.code) : [];
  const [minutes, setMinutes] = useState<number | null>(minuteOptions[0] ?? null);
  // a Álex, MATRIZ le llama «Jefe Arrieta» al apagarla (así está grabado)
  const fill = (id: string, m: number | null) => {
    const surname = surnameFor(id);
    return fillMinutes(fillSurname(msg.text, msg.code === "MTZ-4.05" && surname === "Arrieta" ? "Jefe Arrieta" : surname), m);
  };
  const [text, setText] = useState(() => fill(surnameOfId, minutes));
  const [sending, setSending] = useState(false);
  const pickSurname = (id: string) => {
    setSurnameOfId(id);
    setText(fill(id, minutes));
  };
  const pickMinutes = (m: number) => {
    setMinutes(m);
    setText(fill(surnameOfId, m));
  };
  const clip = withAudio ? clipFor(msg.code, { surname: surnameFor(surnameOfId), minutes }) : null;
  // las privadas llevan la voz al móvil del destinatario; a todos, mejor en la TV
  const [voiceToPhone, setVoiceToPhone] = useState(true);
  const sendsVoice = !!clip && !!recipient && voiceToPhone;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 lg:items-center" onClick={onClose}>
      <div
        className="safe-bottom w-full max-w-xl space-y-2.5 rounded-t border border-term-green/60 bg-term-panel p-4 lg:rounded"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-mono text-sm">{msg.code}</div>
            <div className="text-[10px] tracking-widest text-term-dim">{msg.moment.toUpperCase()}</div>
          </div>
          <button type="button" onClick={onClose} className="h-9 w-9 rounded border border-term-line text-term-dim" aria-label="Cerrar">
            ✕
          </button>
        </div>
        {msg.mode === "VOZ" && (
          <div className="rounded border border-term-amber/70 px-2 py-1.5 text-[11px] text-term-amber">
            {withAudio
              ? "PONLA EN LA TV CON SU VOZ GRABADA, O LÉELA TÚ DESPACIO Y SIN ENTONACIÓN. MANDARLA TAMBIÉN POR LA APP ES OPCIONAL."
              : "LÉELA EN VOZ ALTA, DESPACIO Y SIN ENTONACIÓN. MANDARLA TAMBIÉN POR LA APP ES OPCIONAL."}
          </div>
        )}
        {msg.hint && <div className="text-[11px] leading-snug text-term-green/70">Pista: {msg.hint}</div>}
        {(needsSurname || (withAudio && bySurname(msg.code))) && (
          <label className="block text-[10px] tracking-widest text-term-dim">
            APELLIDO DE
            <select
              value={surnameOfId}
              onChange={(e) => pickSurname(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded border border-term-line bg-term-bg px-2 text-[12px] text-term-green"
            >
              <option value="">(SIN RELLENAR)</option>
              {players.map((p) => (
                <option key={p.player.id} value={p.player.id}>
                  {crewLabel(p.player)}
                </option>
              ))}
            </select>
          </label>
        )}
        {minuteOptions.length > 0 && (
          <label className="block text-[10px] tracking-widest text-term-dim">
            MINUTOS QUE QUEDAN
            <select
              value={minutes ?? ""}
              onChange={(e) => pickMinutes(Number(e.target.value))}
              className="mt-1 min-h-[38px] w-full rounded border border-term-line bg-term-bg px-2 text-[12px] text-term-green"
            >
              {minuteOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        )}
        {withAudio && (
          <div className="space-y-2 rounded border border-term-cyan/60 px-2 py-2">
            <div className="text-[10px] tracking-widest text-term-cyan">
              VOZ GRABADA{clip ? ` · ${clip} · ${Math.round(CLIPS[clip].seconds)} S` : ""}
            </div>
            {clip ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onPlayTv(clip)}
                  className="min-h-[40px] rounded border border-term-cyan bg-term-cyan/10 px-3 text-[11px] tracking-widest text-term-cyan"
                >
                  ▶ EN LA TV
                </button>
                <button
                  type="button"
                  onClick={() => void playLocal(clip)}
                  className="min-h-[40px] rounded border border-term-line px-3 text-[11px] tracking-widest text-term-dim"
                >
                  ▶ ESCUCHAR AQUÍ
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-term-dim">Elige {minuteOptions.length ? "los minutos" : "el apellido"} para la voz.</p>
            )}
            {clip && recipient && (
              <label className="flex items-center gap-2 text-[11px] text-term-green/85">
                <input type="checkbox" checked={voiceToPhone} onChange={(e) => setVoiceToPhone(e.target.checked)} />
                Al mandarlo en privado, que suene también en su móvil
              </label>
            )}
          </div>
        )}
        <label className="block text-[10px] tracking-widest text-term-dim">
          PARA
          <select
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            className="mt-1 min-h-[38px] w-full rounded border border-term-line bg-term-bg px-2 text-[12px] text-term-green"
          >
            <option value="">TODOS</option>
            {players.map((p) => (
              <option key={p.player.id} value={p.player.id}>
                {crewLabel(p.player)}
              </option>
            ))}
          </select>
        </label>
        {msg.to === "CARRIER" && !carrierId && (
          <p className="text-[11px] text-term-red">Elige antes al portador en la guía.</p>
        )}
        <textarea
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          className="w-full rounded border border-term-line bg-term-bg px-3 py-2 text-[13px] text-term-green"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={sending || !text.trim() || (msg.to === "ANY" && !recipient)}
            onClick={async () => {
              setSending(true);
              try {
                await onSend({
                  recipientId: recipient || null,
                  senderLabel: SENDER_FOR_KIND[msg.kind],
                  text: text.trim(),
                  type: msg.kind === "MTZ" ? "SYSTEM" : "TEXT",
                  audio: sendsVoice ? clip : null,
                });
              } finally {
                setSending(false);
              }
            }}
            className="min-h-[42px] flex-1 rounded border border-term-green bg-term-green/10 px-3 text-[11px] tracking-widest text-term-green disabled:opacity-40"
          >
            {sending
              ? "ENVIANDO…"
              : recipient
                ? "MANDAR EN PRIVADO"
                : msg.to === "ANY"
                  ? "ELIGE A QUIÉN"
                  : "MANDAR A TODOS"}
          </button>
          {msg.mode === "VOZ" && (
            <button type="button" onClick={onRead} className="min-h-[42px] rounded border border-term-amber px-3 text-[11px] tracking-widest text-term-amber">
              LEÍDA EN VOZ ALTA
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
