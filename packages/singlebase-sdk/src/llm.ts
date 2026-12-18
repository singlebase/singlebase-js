import type { CallMetadata, DispatchOptions, RpcDispatcher } from "@singlebase/core";

/**
 * Typed helpers for the `llm.*` operations whose result is a checked verdict:
 * `llm.decision` and `llm.moderation`. Every other `llm.*` operation still
 * resolves through the namespace proxy.
 *
 * Both return the verdict itself (the API's `data.result`), not the `{ result }`
 * wrapper the proxy returns, so code can branch on it directly:
 *
 * ```js
 * const { decision } = await sbc.llm.decision({ content, input, options: ["approve", "reject"] });
 * const { action } = await sbc.llm.moderation({ content: comment });
 * ```
 */

/** Material passed to the model: a string, an object, or a list of them. */
export type LlmContent = string | Record<string, unknown> | Array<string | Record<string, unknown>>;

export interface DecisionInput {
  /** Material to decide on. At least `content` or `input` is required. */
  content?: LlmContent;
  /** The question to decide. */
  input?: string;
  /** 2 to 20 distinct answers. Defaults to `["yes", "no"]` server-side. */
  options?: string[];
  /** Lets the model answer `"unsure"` when the material doesn't settle it. */
  allow_unsure?: boolean;
  /** Model to use. Defaults to the project's default model. */
  model?: string;
  /** Your own labels for this call, for automations. Never sent to the model. */
  metadata?: CallMetadata;
}

export interface DecisionResult {
  /** One of `options`, in your spelling, or `"unsure"` when allowed. */
  decision: string;
  /** Between 0 and 1. */
  confidence: number;
  /** One short sentence. */
  reason: string;
}

/** The fixed moderation categories. `policy` applies only when `policy` is sent. */
export type ModerationCategory =
  | "hate"
  | "harassment"
  | "sexual"
  | "sexual_minors"
  | "violence"
  | "self_harm"
  | "illegal"
  | "spam"
  | "pii"
  | "policy";

export interface ModerationInput {
  /** Text to check (required, a non-empty string). */
  content: string;
  /** Optional context about the content, such as where it was posted. */
  input?: string;
  /** Check only these categories. Defaults to all. */
  categories?: Exclude<ModerationCategory, "policy">[];
  /** Your own rules as text, up to 2,000 characters; reported as `policy`. */
  policy?: string;
  /** Model to use. Defaults to the project's default model. */
  model?: string;
  /** Your own labels for this call, for automations. Never sent to the model. */
  metadata?: CallMetadata;
}

export interface ModerationResult {
  /** True when `categories` isn't empty. */
  flagged: boolean;
  /** Set by the gateway: any high or `sexual_minors` blocks, any medium reviews. */
  action: "allow" | "review" | "block";
  /** Flagged categories only, highest severity first. */
  categories: Array<{ name: ModerationCategory; severity: "low" | "medium" | "high" }>;
  reason: string;
}

export interface LlmApi {
  /** `llm.decision`: pick exactly one answer from `options`. */
  decision(input: DecisionInput, options?: DispatchOptions): Promise<DecisionResult>;
  /** `llm.moderation`: check content against the fixed categories. */
  moderation(input: ModerationInput, options?: DispatchOptions): Promise<ModerationResult>;
}

/** Build the typed `llm` helpers on the shared dispatcher. */
export function createLlmApi(dispatcher: RpcDispatcher): LlmApi {
  const verdict = async <TResult>(
    operation: string,
    payload: object,
    options?: DispatchOptions
  ): Promise<TResult> => {
    const data = await dispatcher.dispatch<{ result: TResult }>({ operation, payload }, options);
    return data.result;
  };

  return {
    decision: (input, options) => verdict<DecisionResult>("llm.decision", input, options),
    moderation: (input, options) => verdict<ModerationResult>("llm.moderation", input, options)
  };
}
