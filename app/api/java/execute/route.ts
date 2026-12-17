import { NextRequest, NextResponse } from "next/server";
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.ONLINECOMPILER_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "OnlineCompiler API key is missing." },
        { status: 500 },
      );
    }

    const { code, input = "" } = await request.json();

    if (typeof code !== "string" || !code.trim()) {
      return NextResponse.json(
        { error: "Java code is required." },
        { status: 400 },
      );
    }

    const response = await fetch(
      "https://api.onlinecompiler.io/api/run-code-sync/",
      {
        method: "POST",
        headers: {
          Authorization: apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          compiler: "openjdk-25",
          code,
          input,
        }),
      },
    );

    const result = await response.json();
    console.log(
  "ONLINE COMPILER RESULT:",
  JSON.stringify(result, null, 2),
);

    if (!response.ok) {
      return NextResponse.json(
        { error: result.error || "Java execution failed." },
        { status: response.status },
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Java execution error:", error);

    const message = error instanceof Error ? error.message : "Unknown error";

    return NextResponse.json(
      {
        error: message,
        output: message,
        exit_code: 1,
      },
      { status: 200 },
    );
  }
}
