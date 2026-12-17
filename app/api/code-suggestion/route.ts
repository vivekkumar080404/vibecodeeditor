import { type NextRequest, NextResponse } from "next/server";

interface CodeSuggestionRequest {
  fileContent: string;
  cursorLine: number;
  cursorColumn: number;
  suggestionType: string;
  fileName?: string;
}

interface CodeContext {
  language: string;
  framework: string;
  beforeContext: string;
  currentLine: string;
  afterContext: string;
  cursorPosition: { line: number; column: number };
  isInFunction: boolean;
  isInClass: boolean;
  isAfterComment: boolean;
  incompletePatterns: string[];
}

export async function POST(request: NextRequest) {
  try {
    const body: CodeSuggestionRequest = await request.json();

    const { fileContent, cursorLine, cursorColumn, suggestionType, fileName } =
      body;

    console.log("Received AI Suggestion Request:", {
      fileContentLength: fileContent?.length,
      cursorLine,
      cursorColumn,
      suggestionType,
      fileName,
    });

    // Validate input
    if (!fileContent || cursorLine < 1 || cursorColumn < 1 || !suggestionType) {
      return NextResponse.json(
        { error: "Invalid input parameters" },
        { status: 400 },
      );
    }

    // Analyze code context
    const context = analyzeCodeContext(
      fileContent,
      cursorLine,
      cursorColumn,
      fileName,
    );

    // Build AI prompt
    const prompt = buildPrompt(context, suggestionType);

    // Generate AI suggestion
    const requestId = `AI-${Date.now()}`;

    console.log(`[${requestId}] AI PROMPT LENGTH:`, prompt.length);

    console.time(requestId);

    const generatedSuggestion = await generateSuggestion(prompt);

    console.timeEnd(requestId);

    console.log(`[${requestId}] AI GENERATED SUGGESTION:`, generatedSuggestion);

    // Prevent duplicate function declarations
    const suggestion = preventDuplicateFunction(generatedSuggestion, context);

    return NextResponse.json({
      suggestion,
      context,
      metadata: {
        language: context.language,
        framework: context.framework,
        position: context.cursorPosition,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error("Context analysis error:", error);

    return NextResponse.json(
      {
        error: "Internal server error",
        message: error.message,
      },
      { status: 500 },
    );
  }
}

/**
 * Analyze the code context around the cursor position
 */
function analyzeCodeContext(
  content: string,
  line: number,
  column: number,
  fileName?: string,
): CodeContext {
  const lines = content.split("\n");
  const currentLine = lines[line - 1] || "";

  // Get surrounding context (10 lines before and after)
  const contextRadius = 10;
  const lineIndex = line - 1;

  const startLine = Math.max(0, lineIndex - contextRadius);
  const endLine = Math.min(lines.length, lineIndex + contextRadius + 1);

  const beforeContext = lines.slice(startLine, lineIndex).join("\n");

  const afterContext = lines.slice(lineIndex + 1, endLine).join("\n");

  // Detect language and framework
  const language = detectLanguage(content, fileName);
  const framework = detectFramework(content);

  // Analyze code patterns
  const isInFunction = detectInFunction(lines, line);
  const isInClass = detectInClass(lines, line);
  const isAfterComment = detectAfterComment(currentLine, column);
  const incompletePatterns = detectIncompletePatterns(currentLine, column);

  return {
    language,
    framework,
    beforeContext,
    currentLine,
    afterContext,
    cursorPosition: { line, column },
    isInFunction,
    isInClass,
    isAfterComment,
    incompletePatterns,
  };
}

/**
 * Build AI prompt based on context
 */

function buildPrompt(context: CodeContext, suggestionType: string): string {
  const cursorColumn = Math.max(0, context.cursorPosition.column - 1);

  const beforeCursor = context.currentLine.substring(0, cursorColumn);
  const afterCursor = context.currentLine.substring(cursorColumn);

  const isJava = context.language === "Java";

  const javaRules = isJava
    ? `
JAVA-SPECIFIC RULES:
1. Follow standard Java syntax.
2. Use correct Java keywords, types, and method declarations.
3. Respect the current class and method scope.
4. Do not create a new class if one already exists.
5. Do not create a main method unless the cursor context requires it.
6. Do not repeat access modifiers, return types, or other code already before the cursor.
7. If completing a method, generate only the missing method content.
8. Use System.out.println() for Java console output when appropriate.
9. Ensure brackets and parentheses are correctly balanced.
10. Never use JavaScript or TypeScript syntax.
`
    : "";

  return `You are an intelligent code autocomplete engine.

Your ONLY task is to continue the code at the exact cursor position.

LANGUAGE: ${context.language}
FRAMEWORK: ${context.framework}
SUGGESTION TYPE: ${suggestionType}

CODE BEFORE CURSOR:
${context.beforeContext}
${beforeCursor}<CURSOR>

CODE AFTER CURSOR:
${afterCursor}
${context.afterContext}

CONTEXT INFORMATION:
Inside function: ${context.isInFunction}
Inside class: ${context.isInClass}
After comment: ${context.isAfterComment}
Incomplete patterns: ${context.incompletePatterns.join(", ") || "None"}

STRICT COMPLETION RULES:
1. Generate code starting exactly at the cursor.
2. Never repeat any code appearing before the cursor.
3. Never rewrite or repeat existing code after the cursor.
4. Continue the current statement or declaration instead of starting a new one.
5. Match the surrounding code's indentation and coding style.
6. Do not invent variables, classes, methods, or imports.
7. Do not generate unrelated code or a complete program.
8. Do not provide explanations, Markdown, or code fences.
9. Return only the smallest useful code completion.
10. If no reliable completion is possible, return an empty response.
${javaRules}
OUTPUT:
Return ONLY the code that belongs at <CURSOR>.`;
}

/**
 * Generate suggestion using Ollama
 */
async function generateSuggestion(prompt: string): Promise<string> {
  try {
    const response = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "qwen2.5-coder:3b",
        prompt,
        stream: false,
        keep_alive: "5m",
        options: {
          temperature: 0.1,
          top_p: 0.9,
          top_k: 30,
          repeat_penalty: 1.1,
          num_predict: 80,
          num_ctx: 2048,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`AI service error: ${response.status}`);
    }

    const data = await response.json();

    let suggestion = typeof data.response === "string" ? data.response : "";

    // Remove Markdown code fences
    suggestion = suggestion
      .replace(/^```[\w]*\s*/i, "")
      .replace(/\s*```$/i, "");

    // Remove cursor markers
    suggestion = suggestion.replace(/\|CURSOR\|/g, "").trim();

    if (!suggestion) {
      return "";
    }

    return suggestion;
  } catch (error) {
    console.error("AI generation error:", error);
    return "";
  }
}

/**
 * Prevent the AI from repeating an existing function declaration
 */
function preventDuplicateFunction(
  suggestion: string,
  context: CodeContext,
): string {
  if (!suggestion.trim()) return "";

  const firstLine = suggestion
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);

  if (!firstLine) return "";

  const functionMatch = firstLine.match(
    /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+\*?\s*([A-Za-z_$][\w$]*)\s*\(/,
  );

  if (!functionMatch) return suggestion;

  const functionName = functionMatch[1];

  const cursorColumn = Math.max(0, context.cursorPosition.column - 1);

  const existingCode = [
    context.beforeContext,
    context.currentLine.substring(0, cursorColumn),
  ].join("\n");

  const alreadyExists = new RegExp(
    `\\bfunction\\s+${functionName}\\s*\\(`,
  ).test(existingCode);

  if (alreadyExists) {
    console.warn(`Rejected duplicate AI function suggestion: ${functionName}`);

    return "";
  }

  return suggestion;
}

// Helper functions for code analysis

function detectLanguage(content: string, fileName?: string): string {
  if (fileName) {
    const ext = fileName.split(".").pop()?.toLowerCase();

    const extMap: Record<string, string> = {
      ts: "TypeScript",
      tsx: "TypeScript",
      js: "JavaScript",
      jsx: "JavaScript",
      py: "Python",
      java: "Java",
      go: "Go",
      rs: "Rust",
      php: "PHP",
    };

    if (ext && extMap[ext]) return extMap[ext];
  }

  // Content-based detection
  if (content.includes("interface ") || content.includes(": string")) {
    return "TypeScript";
  }

  if (content.includes("def ") || content.includes("import ")) {
    return "Python";
  }

  if (content.includes("func ") || content.includes("package ")) {
    return "Go";
  }

  return "JavaScript";
}

function detectFramework(content: string): string {
  if (content.includes("import React") || content.includes("useState")) {
    return "React";
  }

  if (content.includes("import Vue") || content.includes("<template>")) {
    return "Vue";
  }

  if (content.includes("@angular/") || content.includes("@Component")) {
    return "Angular";
  }

  if (content.includes("next/") || content.includes("getServerSideProps")) {
    return "Next.js";
  }

  return "None";
}

function detectInFunction(lines: string[], currentLine: number): boolean {
  for (let i = currentLine - 1; i >= 0; i--) {
    const line = lines[i]?.trim() || "";

    // Java and JavaScript function/method declarations
    if (
      /^(?:(?:public|private|protected|static|final|synchronized|abstract)\s+)*(?:[\w<>\[\],.?]+\s+)+\w+\s*\([^)]*\)\s*\{?$/.test(
        line,
      ) ||
      /^(function|def)\s+/.test(line) ||
      /^(const|let|var)\s+\w+\s*=/.test(line)
    ) {
      return true;
    }

    if (line === "}") break;
  }

  return false;
}

function detectInClass(lines: string[], currentLine: number): boolean {
  for (let i = currentLine - 1; i >= 0; i--) {
    const line = lines[i];

    if (line?.match(/^\s*(class|interface)\s+/)) {
      return true;
    }
  }

  return false;
}

function detectAfterComment(line: string, column: number): boolean {
  const beforeCursor = line.substring(0, column);

  return /\/\/.*$/.test(beforeCursor) || /#.*$/.test(beforeCursor);
}

function detectIncompletePatterns(line: string, column: number): string[] {
  const beforeCursor = line.substring(0, column);
  const patterns: string[] = [];

  if (/^\s*(if|while|for)\s*\($/.test(beforeCursor.trim())) {
    patterns.push("conditional");
  }

  if (/^\s*(function|def)\s*$/.test(beforeCursor.trim())) {
    patterns.push("function");
  }

  if (/\{\s*$/.test(beforeCursor)) {
    patterns.push("object");
  }

  if (/\[\s*$/.test(beforeCursor)) {
    patterns.push("array");
  }

  if (/=\s*$/.test(beforeCursor)) {
    patterns.push("assignment");
  }

  if (/\.\s*$/.test(beforeCursor)) {
    patterns.push("method-call");
  }

  return patterns;
}

function getLastNonEmptyLine(lines: string[], currentLine: number): string {
  for (let i = currentLine - 1; i >= 0; i--) {
    const line = lines[i];

    if (line.trim() !== "") return line;
  }

  return "";
}
