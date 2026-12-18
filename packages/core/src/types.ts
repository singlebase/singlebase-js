import type { AuthUIConfig } from "./authui-config.js";

/**
 * Shared transport types. Service-agnostic: every Singlebase service speaks
 * this envelope, so these live in core rather than in any one domain package.
 */

export type Audience = string;

/**
 * Your own labels on a call, such as `{ feature: "refunds", order_id: "o_12" }`,
 * for automations and reporting. Flat: at most 16 keys and 1 KB of JSON, text up
 * to 256 characters. `null` removes an inherited label. Anything else is refused
 * with the error type `INVALID_METADATA`. Never sent to a model, and never proof of anything:
 * a browser can send whatever it likes.
 */
export type CallMetadata = Record<string, string | number | boolean | null>;

export interface SinglebaseOptions {
  /**
   * The API root. Omit it to use `https://v1.api.singlebase.io`; it cannot be
   * null or empty.
   */
  baseUrl?: string;
  /** The project's URL access key. Optional; when set it is appended to `baseUrl`. */
  urlAccessKey?: string;
  /**
   * The `wk_` web key. Optional; when set it is sent as `X-API-Key`. Only a
   * web key ever belongs in browser code.
   */
  apiKey?: string;
  audience?: Audience;
  fetch?: typeof globalThis.fetch;
  /**
   * Labels sent with every call, e.g. `{ app_version: "2.4.1" }`. A label of the
   * same name on a single call wins.
   */
  metadata?: CallMetadata;
  /**
   * Page-wide defaults for the singlebase-authui elements. Configuring them
   * here means one call styles every widget; an attribute on an individual
   * element still wins.
   */
  authui?: AuthUIConfig;
}

export interface RequestEnvelope<TPayload = unknown> {
  operation: string;
  payload: TPayload;
  options?: Record<string, unknown>;
}

export interface SuccessResponse<TData = unknown> {
  data: TData;
  meta: Record<string, unknown>;
  exec_time: number;
}

export interface ErrorResponsePayload {
  type: string;
  status: number;
  message: string;
  details?: unknown;
  trace_id?: string | null;
}

export interface ErrorResponse {
  error: ErrorResponsePayload;
  meta: Record<string, unknown>;
  exec_time: number;
}

export type TransportResponse<TData = unknown> = SuccessResponse<TData> | ErrorResponse;

/**
 * Generic persistence for whatever a domain package needs to keep between
 * page loads. Auth stores its session here; the adapters in storage.ts know
 * nothing about what is inside.
 */
export interface SinglebaseStorage<T = unknown> {
  get(): Promise<T | null> | T | null;
  set(value: T): Promise<void> | void;
  clear(): Promise<void> | void;
}
