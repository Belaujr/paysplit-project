import { ZodType } from "zod";
import { jsonSafe, nairaToKobo, percentToBps } from "./money";
import { SplitError } from "./split-service";

/** An error whose message is safe to show the user. */
export class ApiError extends Error {
  constructor(message: string, public status = 400, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    throw new ApiError("Please check the details and try again.", 400, {
      fields: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  return parsed.data;
}

type Ctx<P> = { params: Promise<P> };

/**
 * Wraps a route handler so every route handles errors the same way:
 *  - return any value  -> sent as JSON (BigInt-safe)
 *  - throw a Response  -> sent as is (this is how requireUser answers 401)
 *  - throw ApiError    -> {error, ...extra} with its status
 *  - throw SplitError  -> 422 with the reason
 *  - anything else     -> logged, and the user sees a generic 500 (no internals leak)
 */
export function route<P = Record<string, never>>(handler: (req: Request, ctx: Ctx<P>) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx<P>): Promise<Response> => {
    try {
      const out = await handler(req, ctx);
      return out instanceof Response ? out : Response.json(jsonSafe(out));
    } catch (e) {
      if (e instanceof Response) return e;
      if (e instanceof ApiError) return Response.json({ error: e.message, ...e.extra }, { status: e.status });
      if (e instanceof SplitError) return Response.json({ error: e.message }, { status: 422 });
      console.error(e);
      return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}


/** Naira input from the client -> kobo, or a friendly 400. */
export function toKobo(v: string | number): bigint {
  try { return nairaToKobo(v); } catch (e) { throw new ApiError(e instanceof Error ? e.message : "Invalid amount", 400); }
}
/** Percent input from the client -> basis points, or a friendly 400. */
export function toBps(v: string | number): bigint {
  try { return percentToBps(v); } catch (e) { throw new ApiError(e instanceof Error ? e.message : "Invalid percentage", 400); }
}
