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
    if (!fileContent || cursorLine < 0 || cursorColumn < 0 || !suggestionType) {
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

    // Call AI service (replace with your AI service)
    const suggestion = await generateSuggestion(prompt);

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
      { error: "Internal server error", message: error.message },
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

  return `You are an expert AI code completion assistant.

Generate a ${suggestionType} suggestion.

Language: ${context.language}
Framework: ${context.framework}

Code before cursor:
${context.beforeContext}
${beforeCursor}

Code after cursor:
${afterCursor}
${context.afterContext}

Instructions:
1. Return only the code that should be inserted at the cursor.
2. Do not repeat code that already exists before the cursor.
3. Do not repeat code that already exists after the cursor.
4. Do not generate unrelated code.
5. Do not return explanations or Markdown code fences.
6. Follow the existing programming language and coding style.
7. Keep the suggestion short and relevant.
8. Avoid repeating the same statements.
9. If no useful completion is possible, return an empty response.

Generate only the missing code:`;
}

/**
 * Generate suggestion using AI service
 */

async function generateSuggestion(prompt: string): Promise<string> {
  try {
    const response = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "qwen2.5-coder:1.5b",
        prompt,
        stream: false,
        options: {
          temperature: 0.2,
          num_predict: 100,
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

    // Return empty if AI gives no useful code
    if (!suggestion) {
      return "";
    }

    return suggestion;
  } catch (error) {
    console.error("AI generation error:", error);
    return "";
  }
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
  if (content.includes("interface ") || content.includes(": string"))
    return "TypeScript";
  if (content.includes("def ") || content.includes("import ")) return "Python";
  if (content.includes("func ") || content.includes("package ")) return "Go";

  return "JavaScript";
}

function detectFramework(content: string): string {
  if (content.includes("import React") || content.includes("useState"))
    return "React";
  if (content.includes("import Vue") || content.includes("<template>"))
    return "Vue";
  if (content.includes("@angular/") || content.includes("@Component"))
    return "Angular";
  if (content.includes("next/") || content.includes("getServerSideProps"))
    return "Next.js";

  return "None";
}

function detectInFunction(lines: string[], currentLine: number): boolean {
  for (let i = currentLine - 1; i >= 0; i--) {
    const line = lines[i];
    if (line?.match(/^\s*(function|def|const\s+\w+\s*=|let\s+\w+\s*=)/))
      return true;
    if (line?.match(/^\s*}/)) break;
  }
  return false;
}

function detectInClass(lines: string[], currentLine: number): boolean {
  for (let i = currentLine - 1; i >= 0; i--) {
    const line = lines[i];
    if (line?.match(/^\s*(class|interface)\s+/)) return true;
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

  if (/^\s*(if|while|for)\s*\($/.test(beforeCursor.trim()))
    patterns.push("conditional");
  if (/^\s*(function|def)\s*$/.test(beforeCursor.trim()))
    patterns.push("function");
  if (/\{\s*$/.test(beforeCursor)) patterns.push("object");
  if (/\[\s*$/.test(beforeCursor)) patterns.push("array");
  if (/=\s*$/.test(beforeCursor)) patterns.push("assignment");
  if (/\.\s*$/.test(beforeCursor)) patterns.push("method-call");

  return patterns;
}

function getLastNonEmptyLine(lines: string[], currentLine: number): string {
  for (let i = currentLine - 1; i >= 0; i--) {
    const line = lines[i];
    if (line.trim() !== "") return line;
  }
  return "";
}
