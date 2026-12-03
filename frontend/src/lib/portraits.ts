/** Ficha de cada personaje para la app: retrato (en /public/retratos) y datos del expediente de las hojas. */
export interface CrewFile {
  role: string;
  age: number;
}

export const CREW_FILES: Record<string, CrewFile> = {
  ENGINEER: { role: "JEFE DE MÁQUINAS", age: 47 },
  MEDIC: { role: "TÉCNICA MÉDICA", age: 34 },
  SECURITY: { role: "SEGURIDAD", age: 31 },
  SCIENTIST: { role: "CIENCIA", age: 27 },
};

export function portraitUrl(characterCode: string | null | undefined): string | null {
  return characterCode && CREW_FILES[characterCode] ? `/retratos/${characterCode}.webp` : null;
}
