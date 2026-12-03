import { createHash, randomBytes, randomInt } from "node:crypto";

/** Tokens opacos y hashing de códigos y tokens (en la base de datos solo se guardan hashes). */

/** Caracteres sin ambigüedad al teclear en el móvil (sin 0/O, 1/I/L). */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Código legible aleatorio: PREFIJO-XXXX (o PREFIJO-XXXX-XXXX con dos grupos). */
export function newAccessCode(prefix: string, groups: number): string {
  let out = prefix;
  for (let g = 0; g < groups; g++) {
    out += "-";
    for (let i = 0; i < 4; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return out;
}

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Los códigos se comparan en mayúsculas y solo por sus letras y dígitos, para que en el móvil den igual
 * los espacios, los guiones o las minúsculas: "cie 6618", "CIE-6618" y "cie6618" son el mismo código.
 */
export function normalizeCode(raw: string | null | undefined): string {
  if (raw == null) return "";
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export const codeHash = (code: string) => sha256Hex(normalizeCode(code));

/** Generador de java.util.Random: el texto corrupto de un archivo sale igual que con el backend anterior. */
class JavaRandom {
  private seed: bigint;
  private static readonly MASK = (1n << 48n) - 1n;

  constructor(seed: bigint) {
    this.seed = (seed ^ 0x5deece66dn) & JavaRandom.MASK;
  }

  private next(bits: number): number {
    this.seed = (this.seed * 0x5deece66dn + 0xbn) & JavaRandom.MASK;
    return Number(BigInt.asIntN(32, this.seed >> BigInt(48 - bits)));
  }

  nextInt(bound: number): number {
    let r = this.next(31);
    const m = bound - 1;
    if ((bound & m) === 0) return Number((BigInt(bound) * BigInt(r)) >> 31n);
    for (let u = r; u - (r = u % bound) + m > 0x7fffffff; u = this.next(31));
    return r;
  }
}

/** Sustituye palabras por bloques de forma determinista (misma salida en cada carga). */
export function corrupt(body: string | null, seed: number): string | null {
  if (body == null) return null;
  const random = new JavaRandom(BigInt(seed) * 31n + 7n);
  let out = "";
  for (const token of body.split(/(?<=\s)|(?=\s)/)) {
    if (!token.trim() || token.length <= 2 || random.nextInt(100) >= 42) out += token;
    else out += "█".repeat(token.length);
  }
  return out;
}
