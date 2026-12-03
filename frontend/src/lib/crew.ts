/** Cómo se muestra a cada tripulante: el personaje y, entre paréntesis, quien lo lleva. */
export function crewLabel(p: { name: string; characterName?: string | null }): string {
  return p.characterName ? `${p.characterName} (${p.name})` : p.name;
}
