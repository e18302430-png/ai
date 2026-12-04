import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { config } from "./config.js";

export const client = new Anthropic();

const WEB_SEARCH = { type: "web_search_20260318", name: "web_search", max_uses: 8 } as const;

interface AskOptions<S extends z.ZodType> {
  system: string;
  prompt: string;
  schema: S;
  webSearch?: boolean;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  maxTokens?: number;
}

/**
 * One structured call to Claude. Returns data validated against `schema`.
 * Uses the server-side refusal fallback, streams (long outputs), and resumes
 * paused server-tool turns (web search) automatically.
 */
export async function ask<S extends z.ZodType>(o: AskOptions<S>): Promise<z.infer<S>> {
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: o.prompt }];

  for (let attempt = 0; attempt < 6; attempt++) {
    const stream = client.beta.messages.stream({
      model: config.model,
      max_tokens: o.maxTokens ?? 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: o.system,
      thinking: { type: "adaptive" },
      output_config: { effort: o.effort ?? "high", format: betaZodOutputFormat(o.schema) },
      ...(o.webSearch ? { tools: [WEB_SEARCH] } : {}),
      messages,
    });
    const msg = await stream.finalMessage();

    if (msg.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: msg.content });
      continue; // server resumes the web-search loop
    }
    if (msg.stop_reason === "refusal") {
      throw new Error(`Claude declined this request (${msg.stop_details?.category ?? "unknown"}).`);
    }
    if (msg.stop_reason === "max_tokens") {
      throw new Error("Response hit max_tokens before finishing.");
    }
    if (msg.parsed_output == null) throw new Error("Claude returned output that did not match the schema.");
    return msg.parsed_output as z.infer<S>;
  }
  throw new Error("Web search turn still paused after several resumes.");
}

/** Free-form text call (used for the HTML preview, which is too large for JSON). */
export async function write(system: string, prompt: string, effort: AskOptions<z.ZodType>["effort"] = "high") {
  const msg = await client.beta.messages
    .stream({
      model: config.model,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      thinking: { type: "adaptive" },
      output_config: { effort },
      messages: [{ role: "user", content: prompt }],
    })
    .finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("Claude declined this request.");
  if (msg.stop_reason === "max_tokens") throw new Error("Preview hit max_tokens before finishing.");
  return msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}
