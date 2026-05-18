import { buildPatientContext } from "@/lib/ai/patient-context";
import { buildSystemPrompt } from "@/lib/ai/system-prompt";
import { getAuthCredentials } from "@/lib/fhir/client";
import type { ChatRequest } from "@/types/chat";
import { NextRequest, NextResponse } from "next/server";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/** Base64-encode a string that may contain non-ASCII characters. */
function toBase64(str: string): string {
  return Buffer.from(str, "utf-8").toString("base64");
}

/** Decode a base64 string back to UTF-8. */
function fromBase64(b64: string): string {
  return Buffer.from(b64, "base64").toString("utf-8");
}

export async function POST(req: NextRequest) {
  // ---- Auth guard ----
  const credentials = await getAuthCredentials();
  if (!credentials) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ---- Env guard ----
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI service is not configured" },
      { status: 503 },
    );
  }

  // ---- Parse body ----
  let body: ChatRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { messages, patientContext: cachedContext } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json(
      { error: "messages must be a non-empty array" },
      { status: 400 },
    );
  }

  // ---- Build patient context (first message or cache miss) ----
  let patientContext: string;
  if (cachedContext) {
    try {
      patientContext = fromBase64(cachedContext);
    } catch {
      patientContext = await buildPatientContext(credentials);
    }
  } else {
    patientContext = await buildPatientContext(credentials);
  }

  const systemPrompt = buildSystemPrompt(patientContext);
  const base64Context = toBase64(patientContext);

  // ---- Build OpenRouter messages ----
  const orMessages = [
    { role: "system", content: systemPrompt },
    ...messages.map((m) => ({ role: m.role, content: m.content })),
  ];

  // ---- Stream from OpenRouter (direct fetch — reliable in Next.js) ----
  const model = process.env.OPENROUTER_MODEL;

  try {
    const orRes = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: orMessages,
        stream: true,
        temperature: 0.3,
        max_tokens: 1024,
      }),
    });

    if (!orRes.ok) {
      const errBody = await orRes.text();
      console.error("[Chat] OpenRouter API error:", orRes.status, errBody);
      return NextResponse.json(
        {
          error:
            orRes.status === 401
              ? "Invalid OpenRouter API key."
              : `AI service error (${orRes.status})`,
        },
        { status: orRes.status === 401 ? 502 : 500 },
      );
    }

    if (!orRes.body) {
      return NextResponse.json(
        { error: "No response body from AI service" },
        { status: 502 },
      );
    }

    // Parse SSE stream → plain text stream
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        const decoder = new TextDecoder();
        const reader = orRes.body!.getReader();

        let buffer = "";

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            // Process complete SSE lines
            const lines = buffer.split("\n");
            // Keep the last (possibly incomplete) line in the buffer
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || !trimmed.startsWith("data: ")) continue;

              const data = trimmed.slice(6); // strip "data: "
              if (data === "[DONE]") continue;

              try {
                const parsed = JSON.parse(data);
                const text = parsed.choices?.[0]?.delta?.content;
                if (text) {
                  controller.enqueue(encoder.encode(text));
                }
              } catch {
                // Ignore malformed JSON chunks
              }
            }
          }
        } catch (err) {
          console.error("[Chat] Stream read error:", err);
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-Patient-Context": base64Context,
      },
    });
  } catch (err) {
    console.error("[Chat] Fetch error:", err);
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Failed to get AI response: ${msg}` },
      { status: 500 },
    );
  }
}
