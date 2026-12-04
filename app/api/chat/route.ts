import { type NextRequest, NextResponse } from "next/server";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface EnhancePromptRequest {
  prompt: string;
  context?: {
    fileName?: string;
    language?: string;
    codeContent?: string;
  };
}

const OLLAMA_URL = "http://localhost:11434/api/generate";
const MODEL = "qwen2.5-coder:1.5b";

const SYSTEM_PROMPT = `You are an expert AI coding assistant and debugging tutor.

You help developers with:
- Code explanations and debugging
- Best practices and architecture advice
- Writing clean, efficient code
- Troubleshooting errors
- Code reviews and optimizations

When explaining errors, clearly explain:
1. Error Explanation
2. Root Cause
3. Location
4. Corrected Code
5. Why the Fix Works
6. How to Prevent It

Always provide clear, practical answers using simple language.
Use proper language-specific code blocks when showing code.
Keep responses concise but comprehensive.`;

function buildPrompt(messages: ChatMessage[]) {
  const latestMessage = messages[messages.length - 1];

  const previousMessages = messages
    .slice(0, -1)
    .slice(-4)
    .map((msg) => {
      return `${msg.role.toUpperCase()}:\n${msg.content}`;
    })
    .join("\n\n");

  return `${SYSTEM_PROMPT}

IMPORTANT DEBUGGING RULES:
- Read the complete ACTIVE FILE CODE provided in the user's latest message.
- Never claim that code is missing if it is visibly present.
- Never invent errors.
- Verify every suspected error against the actual code.
- If the code is valid, clearly say that no obvious error was found.
- Do not provide corrected code unless a real issue exists.
- If terminal output is provided, use it to identify the actual error.
- Explain the exact line or statement responsible for an error.
- Preserve the user's existing code and structure when suggesting fixes.

PREVIOUS CONVERSATION:
${previousMessages || "No previous conversation."}

LATEST USER MESSAGE:
${latestMessage?.content || "No user message provided."}

ASSISTANT:`;
}

async function generateAIResponse(messages: ChatMessage[]) {
  const response = await fetch(OLLAMA_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      prompt: buildPrompt(messages),
      stream: false,
      keep_alive: "10m",
      options: {
        temperature: 0.2,
        top_p: 0.9,
        num_predict: 300,
        repeat_penalty: 1.1,
        num_ctx: 2048,
      },
    }),
    signal: AbortSignal.timeout(120000),
  });

  if (!response.ok) {
    throw new Error(`AI model API error: ${response.status}`);
  }

  const data = await response.json();

  if (!data.response) {
    throw new Error("No response from AI model");
  }

  return data.response.trim();
}

async function streamAIResponse(messages: ChatMessage[]) {
  const response = await fetch(OLLAMA_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      prompt: buildPrompt(messages),
      stream: true,
      keep_alive: "10m",
      options: {
        temperature: 0.2,
        top_p: 0.9,
        num_predict: 300,
        repeat_penalty: 1.1,
        num_ctx: 2048,
      },
    }),
    signal: AbortSignal.timeout(120000),
  });

  if (!response.ok || !response.body) {
    throw new Error(`AI streaming error: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  const stream = new ReadableStream({
    async start(controller) {
      let buffer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.trim()) continue;

            const data = JSON.parse(line);

            if (data.error) {
              throw new Error(data.error);
            }

            if (data.response) {
              controller.enqueue(new TextEncoder().encode(data.response));
            }
          }
        }

        buffer += decoder.decode();

        if (buffer.trim()) {
          const data = JSON.parse(buffer);

          if (data.error) {
            throw new Error(data.error);
          }

          if (data.response) {
            controller.enqueue(new TextEncoder().encode(data.response));
          }
        }

        controller.close();
      } catch (error) {
        controller.error(error);
      } finally {
        reader.releaseLock();
      }
    },

    cancel() {
      reader.cancel();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}

async function enhancePrompt(request: EnhancePromptRequest) {
  const enhancementPrompt = `You are a prompt enhancement assistant.

Original prompt: "${request.prompt}"

Context: ${
    request.context
      ? JSON.stringify(request.context, null, 2)
      : "No additional context"
  }

Make the prompt more specific and detailed.
Include relevant technical context and expected output format.
Maintain the original intent.

Return only the enhanced prompt.`;

  try {
    const response = await fetch(OLLAMA_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        prompt: enhancementPrompt,
        stream: false,
        keep_alive: "10m",
        options: {
          temperature: 0.3,
          num_predict: 300,
          num_ctx: 2048,
        },
      }),
      signal: AbortSignal.timeout(120000),
    });

    if (!response.ok) {
      throw new Error("Failed to enhance prompt");
    }

    const data = await response.json();
    return data.response?.trim() || request.prompt;
  } catch (error) {
    console.error("Prompt enhancement error:", error);
    return request.prompt;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Prompt enhancement
    if (body.action === "enhance") {
      if (!body.prompt || typeof body.prompt !== "string") {
        return NextResponse.json(
          { error: "Prompt is required" },
          { status: 400 },
        );
      }

      const enhancedPrompt = await enhancePrompt(body as EnhancePromptRequest);

      return NextResponse.json({ enhancedPrompt });
    }

    // Regular chat
    const { message, history, stream } = body;
    console.log("BACKEND RECEIVED AI MESSAGE:", {
      messageLength: message?.length,
      messagePreview: message?.slice(0, 1500),
      containsActiveFile: message?.includes("ACTIVE FILE CODE:"),
      containsExpressCode: message?.includes(
        'const express = require("express")',
      ),
      stream,
    });

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required and must be a string" },
        { status: 400 },
      );
    }

    const validHistory: ChatMessage[] = Array.isArray(history)
      ? history.filter(
          (msg: any) =>
            msg &&
            typeof msg === "object" &&
            typeof msg.content === "string" &&
            ["user", "assistant"].includes(msg.role),
        )
      : [];

    const messages: ChatMessage[] = [
      ...validHistory.slice(-5),
      { role: "user", content: message },
    ];

    // Streaming response
    if (stream === true) {
      return await streamAIResponse(messages);
    }

    // Normal JSON response
    const aiResponse = await generateAIResponse(messages);

    return NextResponse.json({
      response: aiResponse,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error in AI chat route:", error);

    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";

    return NextResponse.json(
      {
        error: "Failed to generate AI response",
        details: errorMessage,
        timestamp: new Date().toISOString(),
      },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json({
    status: "AI Chat API is running",
    model: MODEL,
    streaming: true,
    timestamp: new Date().toISOString(),
  });
}
