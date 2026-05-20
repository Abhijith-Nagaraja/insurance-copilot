import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export const MODEL = "claude-sonnet-4-6";

export type ToolDefinition = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
};

export type LlmTurnRequest = {
  system: string;
  systemCacheable?: string; // text to put in a cache_control block (e.g., policy doc)
  messages: { role: "user" | "assistant"; content: string }[];
  tools: ToolDefinition[];
  toolChoice?: { type: "tool"; name: string } | { type: "auto" };
  maxTokens?: number;
};

export type LlmTurnResponse =
  | { kind: "tool_use"; toolName: string; input: Record<string, unknown>; text: string | null }
  | { kind: "text"; text: string };

export async function llmTurn(req: LlmTurnRequest): Promise<LlmTurnResponse> {
  const system: Anthropic.TextBlockParam[] = [{ type: "text", text: req.system }];
  if (req.systemCacheable) {
    system.push({
      type: "text",
      text: req.systemCacheable,
      cache_control: { type: "ephemeral" },
    });
  }

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: req.maxTokens ?? 1024,
    system,
    messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    tools: req.tools as Anthropic.Tool[],
    tool_choice: req.toolChoice ?? { type: "auto" },
  });

  const toolBlock = response.content.find((c) => c.type === "tool_use");
  if (toolBlock && toolBlock.type === "tool_use") {
    const textBlock = response.content.find((c) => c.type === "text");
    return {
      kind: "tool_use",
      toolName: toolBlock.name,
      input: toolBlock.input as Record<string, unknown>,
      text: textBlock && textBlock.type === "text" ? textBlock.text : null,
    };
  }

  const textBlock = response.content.find((c) => c.type === "text");
  return { kind: "text", text: textBlock && textBlock.type === "text" ? textBlock.text : "" };
}
