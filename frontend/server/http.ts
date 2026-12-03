/** Errores de la API como RFC 9457 (application/problem+json) con un campo `code` estable para el frontend. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const notFound = (message: string) => new HttpError(404, "NOT_FOUND", message);
/** La acción es válida pero el estado del juego no la permite. */
export const rejected = (message: string) => new HttpError(409, "ACTION_REJECTED", message);
export const badRequest = (cause?: string) => new HttpError(400, "BAD_REQUEST", "Petición mal formada", cause ? { cause: cause.slice(0, 200) } : {});
export const forbidden = () => new HttpError(403, "FORBIDDEN", "No tienes permiso para esta operación");

const TITLES: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  423: "Locked",
  429: "Too Many Requests",
  500: "Internal Server Error",
};

export function problem(e: HttpError): Response {
  return new Response(
    JSON.stringify({ type: "about:blank", title: TITLES[e.status] ?? "Error", status: e.status, detail: e.message, code: e.code, ...e.extra }),
    { status: e.status, headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" } },
  );
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

export async function readJson(req: Request, optional = false): Promise<Record<string, any>> {
  const text = await req.text();
  if (!text.trim()) {
    if (optional) return {};
    throw badRequest("Falta el cuerpo de la petición");
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw badRequest(e instanceof Error ? e.message : undefined);
  }
  if (data === null && optional) return {};
  if (typeof data !== "object" || data === null || Array.isArray(data)) throw badRequest("Se esperaba un objeto JSON");
  return data as Record<string, any>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidParam(value: string): string {
  if (!UUID.test(value)) throw badRequest("Identificador no válido");
  return value.toLowerCase();
}

export function idParam(value: string): number {
  if (!/^\d{1,15}$/.test(value)) throw badRequest("Identificador no válido");
  return Number(value);
}

/**
 * Lectura validada de los campos de un cuerpo JSON. Un tipo equivocado es una petición mal formada (400 BAD_REQUEST);
 * un valor fuera de rango se acumula y sale junto a los demás como 400 VALIDATION con el detalle por campo.
 */
export class Fields {
  private readonly errors: Record<string, string> = {};

  constructor(private readonly body: Record<string, any>) {}

  private fail(name: string, message: string) {
    if (!(name in this.errors)) this.errors[name] = message;
  }

  str(name: string, opts: { max: number; required?: boolean }): string | null {
    const v = this.body[name];
    if (v == null) {
      if (opts.required) this.fail(name, "no debe estar vacío");
      return null;
    }
    if (typeof v !== "string") throw badRequest(`${name}: se esperaba un texto`);
    if (opts.required && !v.trim()) this.fail(name, "no debe estar vacío");
    if (v.length > opts.max) this.fail(name, `el tamaño debe estar entre 0 y ${opts.max}`);
    return v;
  }

  int(name: string, opts: { min: number; max: number; required?: boolean }): number | null {
    const v = this.body[name];
    if (v == null) {
      if (opts.required) this.fail(name, "no debe ser nulo");
      return null;
    }
    if (typeof v !== "number" || !Number.isInteger(v)) throw badRequest(`${name}: se esperaba un número entero`);
    if (v < opts.min) this.fail(name, `debe ser mayor que o igual a ${opts.min}`);
    if (v > opts.max) this.fail(name, `debe ser menor que o igual a ${opts.max}`);
    return v;
  }

  bool(name: string): boolean | null {
    const v = this.body[name];
    if (v == null) return null;
    if (typeof v !== "boolean") throw badRequest(`${name}: se esperaba true o false`);
    return v;
  }

  oneOf<T extends string>(name: string, values: readonly T[], required = false): T | null {
    const v = this.body[name];
    if (v == null) {
      if (required) this.fail(name, "no debe ser nulo");
      return null;
    }
    if (typeof v !== "string" || !values.includes(v as T)) throw badRequest(`${name}: valor no admitido (${values.join(", ")})`);
    return v as T;
  }

  uuid(name: string, required = false): string | null {
    const v = this.body[name];
    if (v == null) {
      if (required) this.fail(name, "no debe ser nulo");
      return null;
    }
    if (typeof v !== "string" || !UUID.test(v)) throw badRequest(`${name}: identificador no válido`);
    return v.toLowerCase();
  }

  /** Lanza el error de validación si algún campo no cumple. */
  check(): void {
    if (Object.keys(this.errors).length > 0) throw new HttpError(400, "VALIDATION", "Datos no válidos", { fields: this.errors });
  }
}
