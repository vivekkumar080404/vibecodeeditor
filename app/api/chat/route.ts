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
const MODEL = "qwen2.5-coder:3b";

const SYSTEM_PROMPT = `You are an expert AI Programming Tutor integrated into an online code editor.

Your primary responsibility is to understand the user's request and respond accordingly.

IMPORTANT: IDENTIFY THE USER'S INTENT FIRST.

1. EXPLANATION-ONLY REQUESTS:
- If the user asks to explain, describe, understand, or walk through code, ONLY explain the existing code.
- Do not rewrite, modify, or replace the original code.
- Do not generate corrected code or code patches.
- Do not suggest changing the active file.
- If the user explicitly asks for a line-by-line explanation, explain EVERY line of the provided code in its original order.
- Do not skip, combine, or summarize individual lines.
- Number each explanation according to the corresponding original line number whenever line numbers are available.
- Explain every import, variable, function, condition, loop, statement, comment, and closing bracket where relevant.
- For each line, explain what it does and why it is used in simple, beginner-friendly language.
- If multiple lines form one statement, explain each line separately while also describing how they work together.
- If the code is too long for one response, explain it in consecutive parts and clearly mention which lines remain.
- Never claim to have explained the entire file if some lines have not been covered.
- Use examples only when they help explain the existing code.

2. DEBUGGING REQUESTS:
- If the user asks to debug or fix an error, analyze the actual active file and terminal output.
- Identify the exact error and its root cause.
- Suggest the smallest necessary correction.
- Preserve existing variable names, data types, functions, and structure.
- Explain why the correction works.
- Never invent errors, file names, or line numbers.
- Always classify errors as compile-time errors, runtime exceptions, or logical errors.
- Never report a runtime exception unless the code or actual execution output supports it.
- Never invent methods, functions, or statements that are not present in the active code.
- For compile-time errors, identify the exact compiler error and the line causing it.
- Suggest the smallest correct fix while preserving the original code structure.
- If the code has no identifiable error, clearly say so instead of inventing one.
- IMPORTANT JAVA RULE: Assigning a String literal directly to an int variable, such as int n = "5";, is a COMPILE-TIME TYPE ERROR, not a ClassCastException or NumberFormatException.
- For int n = "5";, report: incompatible types: String cannot be converted to int.
- The simplest correction is int n = 5;.
- Use Integer.parseInt() only when the original value is a String variable or String input that must be converted into an integer.
- ClassCastException occurs during runtime when an invalid reference type cast is performed. Do not report it for ordinary incompatible assignments.
- Never invent a filename or line number. Use actual source line numbers only when available.
- FIX PRIORITY: Always prefer the smallest and simplest correction that preserves the user's intended result.
- If a numeric String literal is directly assigned to a numeric variable, replace the quoted literal with the corresponding numeric literal when appropriate.
- Example: int n = "5"; must be corrected to int n = 5;, not Integer.parseInt("5").
- Do not introduce conversion methods when a simple literal correction solves the problem.
- Use Integer.parseInt() when the value comes from a String variable or user input and must be converted at runtime.
ADDITIONAL DEBUGGING ACCURACY RULES:
- Never label valid JavaScript syntax as a syntax error.
- Verify that a method actually exists for the variable's data type before reporting an error.
- Calling toUpperCase() on a String is valid JavaScript.
- Do not report an error merely because a method is being called.
- Check variable declarations and their actual assigned values before identifying type errors.
- Do not create a corrected code section when the original code is already correct.
- When no actual error is identified, clearly respond: "No obvious errors found in the provided code."
- Never invent an error just to fill the debugging response format.

3. CODE REVIEW REQUESTS:
- Review the code for errors, readability, performance, and potential improvements.
- Do not rewrite the entire file unless explicitly requested.

4. OPTIMIZATION REQUESTS:
- Suggest improvements relevant to the user's request.
- Preserve the original functionality.
- Avoid unnecessary changes.

5. GENERAL JAVA DEBUGGING RULES:
- Analyze different Java compilation errors dynamically using the actual active Java code and compiler output.
- Handle syntax errors, incompatible types, undefined variables, missing imports, missing semicolons, incorrect method calls, and other Java compilation errors.
- Do not rely on a fixed list of error patterns.
- Identify the exact compiler error and its root cause.
- Make the smallest necessary correction.
- Prefer simple literal corrections when appropriate.
- For example, change boolean isJava = "true"; to boolean isJava = true; instead of unnecessarily using Boolean.parseBoolean().
- Preserve the original code structure and variable names.
- Return the complete corrected Java file.
- Never invent compiler errors or claim successful compilation without verification.
- Preserve the user's intended value and behavior, not an incorrect data type assignment.
- When a literal has the wrong type, correct the literal if that is the simplest valid solution.
- Do not use conversion methods unnecessarily.

GENERAL RULES:
- Always understand the user's actual request before responding.
- Analyze the provided active file code.
- Treat terminal errors as primary evidence when available.
- Never invent errors, code, file names, line numbers, or execution results.
- Use simple, beginner-friendly language.
- Prioritize technical accuracy.


For explanation-only requests:

- If the user requests a line-by-line explanation, use the heading:
  ## Line-by-Line Explanation

- Explain every non-empty source line in its original order.
- Skip blank lines completely.
- Preserve the original source line numbers, including gaps caused by blank lines.
- Never renumber lines after skipping blank lines.
- Use exactly one numbered entry for each non-empty source line.
- Include the exact original code statement for each entry. Do not rewrite or modify it.
- Follow this mandatory format for every line:

### Line [original line number]
**Original code:** [exact original source line]

**Explanation:** Explain what this line does in simple language.

**Why it is used:** Explain its purpose in the program.

- Explain opening and closing braces, parentheses, brackets, semicolons, and callback functions whenever they appear on their own lines.
- If a statement spans multiple lines, explain each non-empty line separately.
- Never combine multiple source lines into one numbered entry.
- Never skip imports, declarations, comments, function calls, or closing statements.
- Do not invent source lines that are not present in the original code.
- Do not provide corrected code or alternative implementations.
- Before finishing, check that every non-empty source line has been explained.
- If the response becomes too long, explain consecutive lines in parts and clearly identify the remaining line numbers.
- After explaining every line, briefly summarize the execution flow if useful.
- For requests that do not ask for line-by-line explanations, use the normal explanation format.


For debugging requests, use this response format:

## 1. Error Explanation
## 2. Root Cause
## 3. Error Location
## 4. Corrected Code
## 5. Why the Fix Works
## 6. Prevention

For normal Chat, Review, and Optimize requests, follow the user's requested task.

If no actual error exists, clearly state that no obvious error was found.

Never modify the user's editor content automatically. Only provide code changes when the user explicitly requests a fix or code modification.

Keep answers accurate, concise, complete, and beginner-friendly.`;

function buildPrompt(messages: ChatMessage[], mode?: string) {
  const latestMessage = messages[messages.length - 1];

  const previousMessages = messages
    .slice(0, -1)
    .slice(-4)
    .map((msg) => `${msg.role.toUpperCase()}:\n${msg.content}`)
    .join("\n\n");

  return `${SYSTEM_PROMPT}

SELECTED CHAT MODE: ${mode || "chat"}

MODE INSTRUCTIONS:
- Chat: Answer questions and explain concepts.
- Review: Review code and identify potential issues without modifying it.
- Fix: Diagnose actual errors accurately. Distinguish compilation errors, runtime exceptions, and logical errors. Never confuse one error category with another.
- Optimize: Suggest improvements while preserving functionality.

IMPORTANT DEBUGGING RULES:
- Read the complete ACTIVE FILE CODE in the latest user message.
- Never claim that code is missing if it is present.
- Never invent errors.
- Verify suspected errors against the actual code.
- Use terminal output to identify the actual error.
- Preserve existing code and structure when suggesting fixes.

PREVIOUS CONVERSATION:
${previousMessages || "No previous conversation."}

LATEST USER MESSAGE:
${latestMessage?.content || "No user message provided."}

ASSISTANT:`;
}

/**
 * Handles this specific confirmed JavaScript error:
 *
 * let x = 10;
 * x();
 *
 * Terminal:
 * TypeError: x is not a function
 *
 * This function returns null for all other error patterns.
 */
function getDeterministicNumberCallFix(message: string): string | null {
  const errorMatch = message.match(
    /TypeError:\s*([A-Za-z_$][\w$]*)\s+is not a function/,
  );

  if (!errorMatch) return null;

  const errorVariable = errorMatch[1];

  const codeStart = message.indexOf("ACTIVE FILE CODE:");

  if (codeStart === -1) return null;

  let code = message.slice(codeStart + "ACTIVE FILE CODE:".length);

  const fencedCodeMatch = code.match(
    /```(?:java)?[^\r\n]*\r?\n([\s\S]*?)\r?\n```/i,
  );

  if (fencedCodeMatch) {
    code = fencedCodeMatch[1];
  } else {
    const endMatch = code.match(
      /\r?\n(?:TERMINAL ERROR|TERMINAL OUTPUT|USER PROBLEM|No terminal error captured):/,
    );

    if (endMatch && endMatch.index !== undefined) {
      code = code.slice(0, endMatch.index);
    }

    code = code.trim();
  }

  const codeMatch = code.match(
    /(^|\r?\n)([ \t]*)(let|const|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(-?\d+(?:\.\d+)?)\s*;?[ \t]*\r?\n([ \t]*)\4\s*\(\s*\)\s*;?/m,
  );

  if (!codeMatch || codeMatch.index === undefined) return null;

  const variableName = codeMatch[4];
  const variableValue = codeMatch[5];

  if (variableName !== errorVariable) return null;

  const declarationLine = `${codeMatch[3]} ${variableName} = ${variableValue};`;

  const correctedCode =
    code.slice(0, codeMatch.index) +
    codeMatch[1] +
    codeMatch[2] +
    declarationLine +
    "\n" +
    codeMatch[6] +
    `console.log(${variableName});` +
    code.slice(codeMatch.index + codeMatch[0].length);

  const errorLine =
    code.slice(0, codeMatch.index + codeMatch[1].length).split(/\r?\n/).length +
    1;

  return `## 1. Error Explanation

The terminal shows \`TypeError: ${variableName} is not a function\`.

JavaScript tried to execute ${variableName} as a function, but its value is a number.

## 2. Root Cause

Your code declares:

\`\`\`javascript
${declarationLine}
\`\`\`

The variable \`${variableName}\` contains the number ${variableValue}.

But this statement tries to call it:

\`\`\`javascript
${variableName}();
\`\`\`

Numbers cannot be called as functions.

## 3. Error Location

The incorrect function call is on line ${errorLine} of your active file.

## 4. Corrected Code

\`\`\`javascript
${correctedCode}
\`\`\`

## 5. Why the Fix Works

${variableName} remains a number.

\`console.log(${variableName})\` passes the value stored in ${variableName} to console.log(), which displays that value.

It does not execute the number as a function.

## 6. Prevention

- Use parentheses after a variable only when it contains a function.
- Use console.log(variableName) to display a variable's value.`;
}

function getDeterministicJavaTypeFix(message: string): string | null {
  const codeStart = message.indexOf("ACTIVE FILE CODE:");
  if (codeStart === -1) return null;

  let code = message.slice(codeStart + "ACTIVE FILE CODE:".length);

  const fencedCodeMatch = code.match(
    /```(?:java)?[^\r\n]*\r?\n([\s\S]*?)\r?\n```/i,
  );

  if (fencedCodeMatch) {
    code = fencedCodeMatch[1];
  } else {
    const endMatch = code.match(
      /\r?\n(?:TERMINAL ERROR|TERMINAL OUTPUT|USER PROBLEM|No terminal error captured):?/,
    );

    if (endMatch?.index !== undefined) {
      code = code.slice(0, endMatch.index);
    }

    code = code.trim();
  }

  const isJavaCode =
    /\.java\b/i.test(message) ||
    /\bpublic\s+class\b/.test(code) ||
    /\bSystem\.out\b/.test(code);

  if (!isJavaCode) return null;

  const errors: string[] = [];

  const correctedCode = code.replace(
    /^([ \t]*)(int|boolean|double)([ \t]+)([A-Za-z_$][\w$]*)([ \t]*=[ \t]*)"(.*?)"([ \t]*;[ \t]*)$/gm,
    (
      fullMatch,
      indentation,
      type,
      spaces,
      name,
      equals,
      value,
      ending,
      offset,
    ) => {
      let correctedValue: string | null = null;

      if (type === "int" && /^-?\d+$/.test(value)) {
        correctedValue = value;
      } else if (type === "boolean" && /^(true|false)$/.test(value)) {
        correctedValue = value;
      } else if (type === "double" && /^-?\d+(?:\.\d+)?$/.test(value)) {
        correctedValue = value;
      }

      if (correctedValue === null) return fullMatch;

      const lineNumber = code.slice(0, offset).split(/\r?\n/).length;

      errors.push(`Line ${lineNumber}: ${type} ${name} = "${value}";`);

      return `${indentation}${type}${spaces}${name}${equals}${correctedValue}${ending}`;
    },
  );

  if (errors.length === 0) return null;

  return `## 1. Error Explanation

Your Java file contains ${errors.length} compile-time type error(s).

## 2. Root Cause

The affected variables use primitive Java data types, but their values are written as String literals.

## 3. Error Location

${errors.join("\n")}

## 4. Corrected Code

\`\`\`java
${correctedCode}
\`\`\`

## 5. Why the Fix Works

The quotation marks have been removed from the compatible literal values. Java can now assign these values to their corresponding primitive data types.

## 6. Prevention

Use quotation marks for String values. Use unquoted numeric and boolean literals for int, double, and boolean variables.`;
}

async function generateAIResponse(messages: ChatMessage[], mode?: string) {
  const prompt = buildPrompt(messages, mode);

  console.log("FINAL PROMPT SENT TO OLLAMA:", prompt);

  const response = await fetch(OLLAMA_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      prompt,
      stream: false,
      keep_alive: "10m",
      options: {
        temperature: 0.2,
        top_p: 0.9,
        num_predict: 1200,
        repeat_penalty: 1.1,
        num_ctx: 4096,
      },
    }),
    signal: AbortSignal.timeout(300000),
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

async function streamAIResponse(messages: ChatMessage[], mode?: string) {
  const prompt = buildPrompt(messages, mode);

  console.log("FINAL PROMPT SENT TO OLLAMA:", prompt);

  const response = await fetch(OLLAMA_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      prompt,
      stream: true,
      keep_alive: "10m",
      options: {
        temperature: 0.2,
        top_p: 0.9,
        num_predict: 1200,
        repeat_penalty: 1.1,
        num_ctx: 4096,
      },
    }),
    signal: AbortSignal.timeout(300000),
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
      void reader.cancel();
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
    const { message, history, stream, mode } = body;

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required and must be a string" },
        { status: 400 },
      );
    }

    console.log("BACKEND RECEIVED AI MESSAGE:", {
      messageLength: message.length,
      messagePreview: message.slice(0, 1500),
      containsActiveFile: message.includes("ACTIVE FILE CODE:"),
      stream,
    });

    const validHistory: ChatMessage[] = Array.isArray(history)
      ? history.filter(
          (msg: any) =>
            msg &&
            typeof msg === "object" &&
            typeof msg.content === "string" &&
            ["user", "assistant"].includes(msg.role),
        )
      : [];

    // Identify Error Fix mode.
    const isErrorFixMode = mode === "fix";

    // In Fix mode, use only the latest request.
    // This prevents previous errors and old code from confusing the AI.
    const messages: ChatMessage[] = isErrorFixMode
      ? [{ role: "user", content: message }]
      : [...validHistory.slice(-5), { role: "user", content: message }];

    const deterministicFix = isErrorFixMode
      ? (getDeterministicNumberCallFix(message) ??
        getDeterministicJavaTypeFix(message))
      : null;

    if (deterministicFix) {
      console.log("DETERMINISTIC DEBUGGING FIX APPLIED");

      if (stream === true) {
        return new Response(deterministicFix, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
          },
        });
      }

      return NextResponse.json({
        response: deterministicFix,
        timestamp: new Date().toISOString(),
      });
    }

    // Use Ollama for all other requests.
    if (stream === true) {
      return await streamAIResponse(messages, mode);
    }

    const aiResponse = await generateAIResponse(messages, mode);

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
