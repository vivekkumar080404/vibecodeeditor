"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from "react";
import { Terminal } from "xterm";
import { FitAddon } from "xterm-addon-fit";
import { WebLinksAddon } from "xterm-addon-web-links";
import { SearchAddon } from "xterm-addon-search";
import "xterm/css/xterm.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Copy, Trash2, Download } from "lucide-react";
import { cn } from "@/lib/utils";

interface TerminalProps {
  webcontainerUrl?: string;
  className?: string;
  theme?: "dark" | "light";
  webContainerInstance?: any;
  onTerminalReady?: (writeToTerminal: (data: string) => void) => void;
  onCommandError?: (result: {
    command: string;
    output: string;
    exitCode: number;
    fileName?: string;
    lineNumber?: number;
    columnNumber?: number;
  }) => void;
}

export interface TerminalRef {
  writeToTerminal: (data: string) => void;
  clearTerminal: () => void;
  focusTerminal: () => void;
}

const TerminalComponent = forwardRef<TerminalRef, TerminalProps>(
  (
    {
      webcontainerUrl,
      className,
      theme = "dark",
      webContainerInstance,
      onTerminalReady,
      onCommandError,
    },
    ref,
  ) => {
    const terminalRef = useRef<HTMLDivElement>(null);
    const term = useRef<Terminal | null>(null);
    const isTerminalReady = useRef(false);
    const fitAddon = useRef<FitAddon | null>(null);
    const searchAddon = useRef<SearchAddon | null>(null);
    const fitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const resizeObserverRef = useRef<ResizeObserver | null>(null);
    const isDisposedRef = useRef(false);

    const [isConnected, setIsConnected] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [showSearch, setShowSearch] = useState(false);

    const currentLine = useRef<string>("");
    const cursorPosition = useRef<number>(0);
    const commandHistory = useRef<string[]>([]);
    const historyIndex = useRef<number>(-1);
    const currentProcess = useRef<any>(null);
    const shellProcess = useRef<any>(null);

    const terminalThemes = {
      dark: {
        background: "#09090B",
        foreground: "#FAFAFA",
        cursor: "#FAFAFA",
        cursorAccent: "#09090B",
        selection: "#27272A",
        black: "#18181B",
        red: "#EF4444",
        green: "#22C55E",
        yellow: "#EAB308",
        blue: "#3B82F6",
        magenta: "#A855F7",
        cyan: "#06B6D4",
        white: "#F4F4F5",
        brightBlack: "#3F3F46",
        brightRed: "#F87171",
        brightGreen: "#4ADE80",
        brightYellow: "#FDE047",
        brightBlue: "#60A5FA",
        brightMagenta: "#C084FC",
        brightCyan: "#22D3EE",
        brightWhite: "#FFFFFF",
      },
      light: {
        background: "#FFFFFF",
        foreground: "#18181B",
        cursor: "#18181B",
        cursorAccent: "#FFFFFF",
        selection: "#E4E4E7",
        black: "#18181B",
        red: "#DC2626",
        green: "#16A34A",
        yellow: "#CA8A04",
        blue: "#2563EB",
        magenta: "#9333EA",
        cyan: "#0891B2",
        white: "#F4F4F5",
        brightBlack: "#71717A",
        brightRed: "#EF4444",
        brightGreen: "#4ADE80",
        brightYellow: "#FDE047",
        brightBlue: "#60A5FA",
        brightMagenta: "#C084FC",
        brightCyan: "#22D3EE",
        brightWhite: "#FAFAFA",
      },
    };

    const writePrompt = useCallback(() => {
      if (term.current) {
        term.current.write("\r\n$ ");
        currentLine.current = "";
        cursorPosition.current = 0;
      }
    }, []);

    const clearTerminal = useCallback(() => {
      if (term.current) {
        term.current.clear();
        term.current.writeln("🚀 WebContainer Terminal");
        writePrompt();
      }
    }, [writePrompt]);

    useImperativeHandle(
      ref,
      () => ({
        writeToTerminal: (data: string) => {
          if (
            typeof data === "string" &&
            term.current &&
            isTerminalReady.current
          ) {
            term.current.write(data);
          }
        },
        clearTerminal: () => {
          clearTerminal();
        },
        focusTerminal: () => {
          if (term.current) {
            term.current.focus();
          }
        },
      }),
      [clearTerminal],
    );

    const executeCommand = useCallback(
      async (command: string) => {
        if (!webContainerInstance || !term.current) return;

        if (
          command.trim() &&
          commandHistory.current[commandHistory.current.length - 1] !== command
        ) {
          commandHistory.current.push(command);
        }

        historyIndex.current = -1;

        try {
          if (command.trim() === "clear") {
            term.current.clear();
            writePrompt();
            return;
          }

          if (command.trim() === "history") {
            commandHistory.current.forEach((cmd, index) => {
              term.current!.writeln(`  ${index + 1}  ${cmd}`);
            });
            writePrompt();
            return;
          }

          if (command.trim() === "") {
            writePrompt();
            return;
          }

          const parts = command.trim().split(" ");
          const cmd = parts[0];
          const args = parts.slice(1);

          term.current.writeln("");

          const process = await webContainerInstance.spawn(cmd, args, {
            terminal: {
              cols: term.current.cols,
              rows: term.current.rows,
            },
          });

          currentProcess.current = process;

          // Capture actual command output while displaying it.
          let commandOutput = "";
          let errorSummaryShown = false;

          const appendErrorDetails = (rawOutput: string) => {
            if (errorSummaryShown) return;

            // Remove ANSI color codes before parsing.
            const cleanOutput = rawOutput.replace(/\u001b\[[0-9;]*m/g, "");

            // Check whether the output contains a JavaScript/TypeScript error.
            const hasError =
              /(?:ReferenceError|TypeError|SyntaxError|RangeError|URIError|EvalError|Error):/i.test(
                cleanOutput,
              );

            if (!hasError) return;

            // Find the project file location from the stack trace.
            const locationMatches = [
              ...cleanOutput.matchAll(
                /(?:file:\/\/\/home\/[^/\s]+\/)?(?:\/home\/[^/\s]+\/)?((?:src\/)?[^/\s():]+\.(?:js|jsx|ts|tsx|mjs|cjs))(?:#cjs)?(?::(\d+))(?::(\d+))?/g,
              ),
            ];

            if (locationMatches.length === 0) return;

            const errorMatch = locationMatches[0];

            const fileName = errorMatch[1];
            const lineNumber = Number(errorMatch[2]);
            const columnNumber = errorMatch[3]
              ? Number(errorMatch[3])
              : undefined;

            const message =
              cleanOutput
                .split(/\r?\n/)
                .find((line) =>
                  /(?:ReferenceError|TypeError|SyntaxError|RangeError|URIError|EvalError|Error):/i.test(
                    line,
                  ),
                )
                ?.trim() || "Command execution failed";

            errorSummaryShown = true;

            console.log("TERMINAL ERROR DATA:", {
              command,
              output: cleanOutput,
              fileName,
              lineNumber,
              columnNumber,
            });

            onCommandError?.({
              command,
              output: cleanOutput,
              exitCode: 1,
              fileName,
              lineNumber,
              columnNumber,
            });

            // Append details without removing the original error.
            term.current?.writeln("");
            term.current?.writeln("❌ ERROR DETAILS");
            term.current?.writeln(`File: ${fileName}`);
            term.current?.writeln(`Line: ${lineNumber}`);

            if (columnNumber !== undefined) {
              term.current?.writeln(`Column: ${columnNumber}`);
            }

            term.current?.writeln(`Message: ${message}`);
          };

          const outputPromise = process.output.pipeTo(
            new WritableStream({
              write(data) {
                commandOutput += data;

                if (term.current) {
                  term.current.write(data);
                }

                // Check errors even while a development server is running.
                appendErrorDetails(commandOutput.slice(-12000));
              },
            }),
          );

          const exitCode = await process.exit;

          await outputPromise;

          currentProcess.current = null;

          // Handle failed commands if the streaming output did not detect the error.
          if (exitCode !== 0 && exitCode !== 130 && !errorSummaryShown) {
            appendErrorDetails(commandOutput.slice(-12000));
          }

          writePrompt();
        } catch (error) {
          currentProcess.current = null;

          const errorMessage =
            error instanceof Error ? error.message : String(error);

          term.current?.writeln(`\r\n❌ ${errorMessage}`);

          onCommandError?.({
            command,
            output: errorMessage,
            exitCode: 1,
          });

          writePrompt();
        }
      },
      [webContainerInstance, writePrompt, onCommandError],
    );

    const handleTerminalInput = useCallback(
      (data: string) => {
        if (!term.current) return;

        switch (data) {
          case "\r":
            executeCommand(currentLine.current);
            break;

          case "\u007F":
            if (cursorPosition.current > 0) {
              currentLine.current =
                currentLine.current.slice(0, cursorPosition.current - 1) +
                currentLine.current.slice(cursorPosition.current);

              cursorPosition.current--;
              term.current.write("\b \b");
            }
            break;

          case "\u0003":
            if (currentProcess.current) {
              currentProcess.current.kill();
              currentProcess.current = null;
            }

            term.current.writeln("^C");
            writePrompt();
            break;

          case "\u001b[A":
            if (commandHistory.current.length > 0) {
              if (historyIndex.current === -1) {
                historyIndex.current = commandHistory.current.length - 1;
              } else if (historyIndex.current > 0) {
                historyIndex.current--;
              }

              const historyCommand =
                commandHistory.current[historyIndex.current];

              term.current.write(
                "\r$ " + " ".repeat(currentLine.current.length) + "\r$ ",
              );

              term.current.write(historyCommand);
              currentLine.current = historyCommand;
              cursorPosition.current = historyCommand.length;
            }
            break;

          case "\u001b[B":
            if (historyIndex.current !== -1) {
              if (historyIndex.current < commandHistory.current.length - 1) {
                historyIndex.current++;

                const historyCommand =
                  commandHistory.current[historyIndex.current];

                term.current.write(
                  "\r$ " + " ".repeat(currentLine.current.length) + "\r$ ",
                );

                term.current.write(historyCommand);
                currentLine.current = historyCommand;
                cursorPosition.current = historyCommand.length;
              } else {
                historyIndex.current = -1;

                term.current.write(
                  "\r$ " + " ".repeat(currentLine.current.length) + "\r$ ",
                );

                currentLine.current = "";
                cursorPosition.current = 0;
              }
            }
            break;

          default:
            if (data >= " " || data === "\t") {
              currentLine.current =
                currentLine.current.slice(0, cursorPosition.current) +
                data +
                currentLine.current.slice(cursorPosition.current);

              cursorPosition.current++;
              term.current.write(data);
            }
            break;
        }
      },
      [executeCommand, writePrompt],
    );

    const initializeTerminal = useCallback(() => {
      if (!terminalRef.current || term.current) return;

      isDisposedRef.current = false;

      const element = terminalRef.current;

      const terminal = new Terminal({
        cursorBlink: true,
        fontFamily: '"Fira Code", "JetBrains Mono", "Consolas", monospace',
        fontSize: 14,
        lineHeight: 1.2,
        letterSpacing: 0,
        theme: terminalThemes[theme],
        allowTransparency: false,
        convertEol: true,
        scrollback: 1000,
        tabStopWidth: 4,
      });

      const fitAddonInstance = new FitAddon();
      const webLinksAddon = new WebLinksAddon();
      const searchAddonInstance = new SearchAddon();

      terminal.loadAddon(fitAddonInstance);
      terminal.loadAddon(webLinksAddon);
      terminal.loadAddon(searchAddonInstance);

      term.current = terminal;
      fitAddon.current = fitAddonInstance;
      searchAddon.current = searchAddonInstance;

      let terminalOpened = false;

      const safeFit = () => {
        if (
          isDisposedRef.current ||
          term.current !== terminal ||
          !terminalOpened ||
          !element.isConnected ||
          element.clientWidth <= 0 ||
          element.clientHeight <= 0
        ) {
          return;
        }

        try {
          fitAddonInstance.fit();
        } catch (error) {
          console.warn("Terminal fit error:", error);
        }
      };

      const openWhenSized = () => {
        if (
          isDisposedRef.current ||
          term.current !== terminal ||
          !element.isConnected
        ) {
          return;
        }

        // Wait until the terminal container has a real size.
        if (element.clientWidth <= 0 || element.clientHeight <= 0) {
          fitTimeoutRef.current = setTimeout(openWhenSized, 50);
          return;
        }

        try {
          // Open xterm only after the container has a valid size.
          terminal.open(element);
          terminalOpened = true;

          isTerminalReady.current = true;

          terminal.onData(handleTerminalInput);

          terminal.writeln("🚀 WebContainer Terminal");
          terminal.writeln("Type 'help' for available commands");
          writePrompt();

          fitTimeoutRef.current = setTimeout(safeFit, 50);
        } catch (error) {
          console.error("Terminal initialization error:", error);
        }
      };

      // Refit when the terminal container changes size.
      const observer = new ResizeObserver(() => {
        if (!terminalOpened) {
          if (fitTimeoutRef.current !== null) {
            clearTimeout(fitTimeoutRef.current);
          }

          openWhenSized();
          return;
        }

        requestAnimationFrame(safeFit);
      });

      observer.observe(element);
      resizeObserverRef.current = observer;

      // Start initialization after checking the container dimensions.
      openWhenSized();

      return terminal;
    }, [theme, handleTerminalInput, writePrompt]);

    const connectToWebContainer = useCallback(async () => {
      if (!webContainerInstance || !term.current) return;

      try {
        setIsConnected(true);
        term.current.writeln("✅ Connected to WebContainer");
        term.current.writeln("Ready to execute commands");
        writePrompt();
      } catch (error) {
        setIsConnected(false);
        term.current.writeln("❌ Failed to connect to WebContainer");
        console.error("WebContainer connection error:", error);
      }
    }, [webContainerInstance, writePrompt]);

    const copyTerminalContent = useCallback(async () => {
      if (term.current) {
        const content = term.current.getSelection();

        if (content) {
          try {
            await navigator.clipboard.writeText(content);
          } catch (error) {
            console.error("Failed to copy to clipboard:", error);
          }
        }
      }
    }, []);

    const downloadTerminalLog = useCallback(() => {
      if (term.current) {
        const buffer = term.current.buffer.active;
        let content = "";

        for (let i = 0; i < buffer.length; i++) {
          const line = buffer.getLine(i);

          if (line) {
            content += line.translateToString(true) + "\n";
          }
        }

        const blob = new Blob([content], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");

        a.href = url;
        a.download = `terminal-log-${new Date().toISOString().slice(0, 19)}.txt`;
        a.click();

        URL.revokeObjectURL(url);
      }
    }, []);

    const searchInTerminal = useCallback((search: string) => {
      if (searchAddon.current && search) {
        searchAddon.current.findNext(search);
      }
    }, []);

    // Initialize terminal
    useEffect(() => {
      initializeTerminal();

      return () => {
        // Mark the terminal as disposed.
        isDisposedRef.current = true;
        isTerminalReady.current = false;

        // Clear the pending fit timeout.
        if (fitTimeoutRef.current !== null) {
          clearTimeout(fitTimeoutRef.current);
          fitTimeoutRef.current = null;
        }

        // Stop observing terminal size changes.
        resizeObserverRef.current?.disconnect();
        resizeObserverRef.current = null;

        // Stop running processes.
        if (currentProcess.current) {
          currentProcess.current.kill();
          currentProcess.current = null;
        }

        if (shellProcess.current) {
          shellProcess.current.kill();
          shellProcess.current = null;
        }

        // Clear references before disposing the terminal.
        const terminal = term.current;

        term.current = null;
        fitAddon.current = null;
        searchAddon.current = null;

        terminal?.dispose();
      };
    }, [initializeTerminal]);

    useEffect(() => {
      if (!term.current || !isTerminalReady.current || !onTerminalReady) {
        return;
      }

      onTerminalReady((data: string) => {
        if (term.current && isTerminalReady.current) {
          term.current.write(data);
        }
      });
    }, []);

    // Connect to WebContainer
    useEffect(() => {
      if (webContainerInstance && term.current && !isConnected) {
        connectToWebContainer();
      }
    }, [webContainerInstance, connectToWebContainer, isConnected]);

    return (
      <div
        className={cn(
          "flex flex-col h-full bg-background border rounded-lg overflow-hidden",
          className,
        )}
      >
        {/* Terminal Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/50">
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
            </div>

            <span className="text-sm font-medium">WebContainer Terminal</span>

            {isConnected && (
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                <span className="text-xs text-muted-foreground">Connected</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            {showSearch && (
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Search..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    searchInTerminal(e.target.value);
                  }}
                  className="h-6 w-32 text-xs"
                />
              </div>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowSearch(!showSearch)}
              className="h-6 w-6 p-0"
            >
              <Search className="h-3 w-3" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={copyTerminalContent}
              className="h-6 w-6 p-0"
            >
              <Copy className="h-3 w-3" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={downloadTerminalLog}
              className="h-6 w-6 p-0"
            >
              <Download className="h-3 w-3" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={clearTerminal}
              className="h-6 w-6 p-0"
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        </div>

        {/* Terminal Content */}
        <div className="flex-1 relative">
          <div
            ref={terminalRef}
            className="absolute inset-0 p-2"
            style={{
              background: terminalThemes[theme].background,
            }}
          />
        </div>
      </div>
    );
  },
);

TerminalComponent.displayName = "TerminalComponent";

export default TerminalComponent;
