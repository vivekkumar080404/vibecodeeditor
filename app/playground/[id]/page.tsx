"use client";

import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";

import { useFileExplorer } from "@/features/playground/components/actions/hooks/useFileExplorer";
import { PlaygroundThemeToggle } from "@/features/playground/components/theme-toggle";
import { usePlayground } from "@/features/playground/components/actions/hooks/usePlayground";

import TemplateFileTree from "@/features/playground/components/actions/template-file-tree";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import React, { useCallback, useEffect, useRef, useState } from "react";

import {
  FileText,
  AlertCircle,
  Save,
  X,
  Settings,
  Play,
  Terminal,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";

import { TemplateFile, TemplateFolder } from "@/features/playground/types";

import { PlaygroundEditor } from "@/features/playground/components/actions/playground-editor";

import { useWebContainer } from "@/features/webContainers/hooks/useWebContainer";
import dynamic from "next/dynamic";

const WebContainerPreview = dynamic(
  () => import("@/features/webContainers/components/webcontainer-preview"),
  { ssr: false },
);

import LoadingStep from "@/components/ui/loader";
import { findFilePath } from "@/features/playground/libs";
import ToggleAI from "@/features/playground/components/actions/toggle-ai";
import { useAISuggestions } from "@/features/ai/hooks/useAISuggestion";

const Page = () => {
  const { id } = useParams<{ id: string }>();

  const [isPreviewVisible, setIsPreviewVisible] = useState(true);

  const [writeToTerminal, setWriteToTerminal] = useState<
    ((data: string) => void) | null
  >(null);

  const [lastCommandError, setLastCommandError] = useState<{
    command: string;
    output: string;
    exitCode: number;
    fileName?: string;
    lineNumber?: number;
    columnNumber?: number;
  } | null>(null);

  // Stable callback: prevents terminal reinitialization when an error is captured.
  const handleTerminalCommandError = useCallback(
    (result: {
      command: string;
      output: string;
      exitCode: number;
      fileName?: string;
      lineNumber?: number;
      columnNumber?: number;
    }) => {
      console.log("CAPTURED COMMAND:", result.command);
      console.log("CAPTURED OUTPUT:", result.output);
      console.log("CAPTURED EXIT CODE:", result.exitCode);

      setLastCommandError(result);
    },
    [],
  );

  const [isRunningJava, setIsRunningJava] = useState(false);
  const [javaInput, setJavaInput] = useState("");
  const [javaOutput, setJavaOutput] = useState("");

  const { playgroundData, templateData, isLoading, error, saveTemplateData } =
    usePlayground(id);

  // Check whether the current project is Java
  const isJavaTemplate = playgroundData?.template === "JAVA";

  // Java console must remain visible
  const isRightPanelVisible = isPreviewVisible || isJavaTemplate;

  const aiSuggestion = useAISuggestions();

  console.log("Full Playground Data:", JSON.stringify(playgroundData, null, 2));

  const {
    activeFileId,
    closeAllFiles,
    openFile,
    closeFile,
    updateFileContent,
    handleAddFile,
    handleAddFolder,
    handleDeleteFile,
    handleDeleteFolder,
    handleRenameFile,
    handleRenameFolder,
    openFiles,
    setTemplateData,
    setActiveFileId,
    setPlaygroundId,
    setOpenFiles,
  } = useFileExplorer();

  // WebContainer hook
  const {
    serverUrl,
    isLoading: containerLoading,
    error: containerError,
    instance,
    writeFileSync,
    //@ts-ignore
  } = useWebContainer({ templateData });

  const lastSyncedContent = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    setPlaygroundId(id);
  }, [id, setPlaygroundId]);

  useEffect(() => {
    if (templateData && !openFiles.length) {
      setTemplateData(templateData);
    }
  }, [templateData, setTemplateData, openFiles.length]);

  // File and folder handlers
  const wrappedHandleAddFile = useCallback(
    (newFile: TemplateFile, parentPath: string) => {
      return handleAddFile(
        newFile,
        parentPath,
        writeFileSync!,
        instance,
        saveTemplateData,
      );
    },
    [handleAddFile, writeFileSync, instance, saveTemplateData],
  );

  const wrappedHandleAddFolder = useCallback(
    (newFolder: TemplateFolder, parentPath: string) => {
      return handleAddFolder(newFolder, parentPath, instance, saveTemplateData);
    },
    [handleAddFolder, instance, saveTemplateData],
  );

  const wrappedHandleDeleteFile = useCallback(
    (file: TemplateFile, parentPath: string) => {
      return handleDeleteFile(file, parentPath, saveTemplateData);
    },
    [handleDeleteFile, saveTemplateData],
  );

  const wrappedHandleDeleteFolder = useCallback(
    (folder: TemplateFolder, parentPath: string) => {
      return handleDeleteFolder(folder, parentPath, saveTemplateData);
    },
    [handleDeleteFolder, saveTemplateData],
  );

  const wrappedHandleRenameFile = useCallback(
    (
      file: TemplateFile,
      newFilename: string,
      newExtension: string,
      parentPath: string,
    ) => {
      return handleRenameFile(
        file,
        newFilename,
        newExtension,
        parentPath,
        saveTemplateData,
      );
    },
    [handleRenameFile, saveTemplateData],
  );

  const wrappedHandleRenameFolder = useCallback(
    (folder: TemplateFolder, newFolderName: string, parentPath: string) => {
      return handleRenameFolder(
        folder,
        newFolderName,
        parentPath,
        saveTemplateData,
      );
    },
    [handleRenameFolder, saveTemplateData],
  );

  const activeFile = openFiles.find((file) => file.id === activeFileId);
  console.log("ACTIVE FILE ID:", activeFileId);
  console.log("OPEN FILES:", openFiles);
  console.log("MATCHED ACTIVE FILE:", activeFile);
  console.log("REAL ACTIVE FILE:", activeFile);

  // Java execution
  const handleRunJava = async () => {
    if (!isJavaTemplate) return;

    if (!activeFile || activeFile.fileExtension.toLowerCase() !== "java") {
      toast.error("Please open a Java file first.");
      return;
    }

    setIsRunningJava(true);
    setJavaOutput("Running Java program...\n");

    try {
      const response = await fetch("/api/java/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          code: activeFile.content,
          input: javaInput,
        }),
      });

      const result = await response.json();

      // Check actual API response in browser console
      console.log("JAVA API RESPONSE:", JSON.stringify(result, null, 2));

      if (!response.ok) {
        throw new Error(result.error || "Java execution failed.");
      }

      const output =
        result.output ||
        result.stdout ||
        result.stderr ||
        result.error ||
        "Program executed, but no output was returned.";

      const finalOutput =
        typeof output === "string" ? output : JSON.stringify(output, null, 2);

      console.log("JAVA OUTPUT TO DISPLAY:", finalOutput);

      setJavaOutput(finalOutput);

      if (result.exit_code === 0) {
        toast.success("Java program executed successfully.");
      } else if (typeof result.exit_code === "number") {
        toast.error("Java program finished with an error.");
      } else {
        toast.info("Execution finished. Check the output.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";

      setJavaOutput("Execution failed:\n" + message);
      toast.error(message);
    } finally {
      setIsRunningJava(false);
    }
  };

  const hasUnsavedChanges = openFiles.some((file) => file.hasUnsavedChanges);

  const handleFileSelect = (file: TemplateFile) => {
    console.log("HandlePath", file);
    openFile(file);
  };

  // Save individual file
  const handleSave = useCallback(
    async (fileId?: string) => {
      const targetFileId = fileId || activeFileId;

      if (!targetFileId) return;

      const fileToSave = openFiles.find((file) => file.id === targetFileId);

      if (!fileToSave) return;

      const latestTemplateData = useFileExplorer.getState().templateData;

      if (!latestTemplateData) return;

      try {
        const filePath = findFilePath(fileToSave, latestTemplateData);

        if (!filePath) {
          toast.error(
            `Could not find path for file: ${fileToSave.filename}.${fileToSave.fileExtension}`,
          );
          return;
        }

        // Clone template data
        const updatedTemplateData = JSON.parse(
          JSON.stringify(latestTemplateData),
        );

        const updateFileContent = (items: any[]): any[] => {
          return items.map((item: any) => {
            if ("folderName" in item) {
              return {
                ...item,
                items: updateFileContent(item.items),
              };
            } else if (
              item.filename === fileToSave.filename &&
              item.fileExtension === fileToSave.fileExtension
            ) {
              return {
                ...item,
                content: fileToSave.content,
              };
            }

            return item;
          });
        };

        updatedTemplateData.items = updateFileContent(
          updatedTemplateData.items,
        );

        // Sync with WebContainer when available
        if (writeFileSync) {
          await writeFileSync(filePath, fileToSave.content);

          lastSyncedContent.current.set(fileToSave.id, fileToSave.content);

          if (instance && instance.fs) {
            await instance.fs.writeFile(filePath, fileToSave.content);
          }
        }

        // Save to database
        await saveTemplateData(updatedTemplateData);

        setTemplateData(updatedTemplateData);

        const updatedOpenFiles = openFiles.map((file) =>
          file.id === targetFileId
            ? {
                ...file,
                content: fileToSave.content,
                originalContent: fileToSave.content,
                hasUnsavedChanges: false,
              }
            : file,
        );

        setOpenFiles(updatedOpenFiles);

        toast.success(
          `Saved ${fileToSave.filename}.${fileToSave.fileExtension}`,
        );
      } catch (error) {
        console.error("Error saving file:", error);

        toast.error(
          `Failed to save ${fileToSave.filename}.${fileToSave.fileExtension}`,
        );

        throw error;
      }
    },
    [
      activeFileId,
      openFiles,
      writeFileSync,
      instance,
      saveTemplateData,
      setTemplateData,
      setOpenFiles,
    ],
  );

  // Save all files
  const handleSaveAll = async () => {
    const unsavedFiles = openFiles.filter((file) => file.hasUnsavedChanges);

    if (unsavedFiles.length === 0) {
      toast.info("No unsaved changes");
      return;
    }

    try {
      await Promise.all(unsavedFiles.map((file) => handleSave(file.id)));

      toast.success(`Saved ${unsavedFiles.length} file(s)`);
    } catch (error) {
      toast.error("Failed to save some files");
    }
  };

  // Ctrl + S keyboard shortcut
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "s") {
        e.preventDefault();
        handleSave();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleSave]);

  // Error state
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] p-4">
        <AlertCircle className="h-12 w-12 text-red-500 mb-4" />

        <h2 className="text-xl font-semibold text-red-600 mb-2">
          Something went wrong
        </h2>

        <p className="text-gray-600 mb-4">{error}</p>

        <Button onClick={() => window.location.reload()} variant="destructive">
          Try Again
        </Button>
      </div>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] p-4">
        <div className="w-full max-w-md p-6 rounded-lg shadow-sm border">
          <h2 className="text-xl font-semibold mb-6 text-center">
            Loading Playground
          </h2>

          <div className="mb-8">
            <LoadingStep
              currentStep={1}
              step={1}
              label="Loading playground data"
            />

            <LoadingStep
              currentStep={2}
              step={2}
              label="Setting up environment"
            />

            <LoadingStep currentStep={3} step={3} label="Ready to code" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <>
        <TemplateFileTree
          data={templateData!}
          onFileSelect={handleFileSelect}
          selectedFile={activeFile}
          title="File Explorer"
          onAddFile={wrappedHandleAddFile}
          onAddFolder={wrappedHandleAddFolder}
          onDeleteFile={wrappedHandleDeleteFile}
          onDeleteFolder={wrappedHandleDeleteFolder}
          onRenameFile={wrappedHandleRenameFile}
          onRenameFolder={wrappedHandleRenameFolder}
        />

        <SidebarInset>
          {/* Header */}
          <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
            <SidebarTrigger className="-ml-1" />

            <Separator orientation="vertical" className="mr-2 h-4" />

            <div className="flex flex-1 items-center gap-2">
              <div className="flex flex-col flex-1">
                <h1 className="text-sm font-medium">
                  {playgroundData?.title || "Code Playground"}
                </h1>

                <p className="text-xs text-muted-foreground">
                  {openFiles.length} File(s) open
                  {hasUnsavedChanges && " . Unsaved changes"}
                </p>
              </div>

              <div className="flex items-center gap-1">
                {/* Save */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleSave()}
                      disabled={!activeFile || !activeFile.hasUnsavedChanges}
                    >
                      <Save className="size-4" />
                    </Button>
                  </TooltipTrigger>

                  <TooltipContent>Save (Ctrl + S)</TooltipContent>
                </Tooltip>

                {/* Save All */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleSaveAll}
                      disabled={!hasUnsavedChanges}
                    >
                      <Save className="h-4 w-4" />
                      All
                    </Button>
                  </TooltipTrigger>

                  <TooltipContent>Save All (Ctrl+Shift+S)</TooltipContent>
                </Tooltip>

                {/* Java Run Button */}
                {isJavaTemplate && (
                  <Button
                    size="sm"
                    onClick={handleRunJava}
                    disabled={
                      isRunningJava ||
                      !activeFile ||
                      activeFile.fileExtension.toLowerCase() !== "java"
                    }
                  >
                    <Play className="size-4 mr-1" />

                    {isRunningJava ? "Running..." : "Run"}
                  </Button>
                )}

                {/* AI Suggestions */}
                <ToggleAI
                  isEnabled={aiSuggestion.isEnabled}
                  onToggle={aiSuggestion.toggleEnabled}
                  suggestionLoading={aiSuggestion.isLoading}
                  activeFileName={
                    activeFile
                      ? `${activeFile.filename}.${activeFile.fileExtension}`
                      : undefined
                  }
                  activeFileContent={activeFile?.content ?? ""}
                  activeFileLanguage={(() => {
                    switch (activeFile?.fileExtension?.toLowerCase()) {
                      case "js":
                      case "jsx":
                        return "JavaScript";
                      case "ts":
                      case "tsx":
                        return "TypeScript";
                      case "html":
                        return "HTML";
                      case "css":
                        return "CSS";
                      case "json":
                        return "JSON";
                      case "md":
                        return "Markdown";
                      case "py":
                        return "Python";
                      case "java":
                        return "Java";
                      default:
                        return activeFile?.fileExtension ?? "Text";
                    }
                  })()}
                  lastCommandError={lastCommandError}
                />

                <PlaygroundThemeToggle />

                {/* Settings */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="outline">
                      <Settings className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      disabled={isJavaTemplate}
                      onClick={() => setIsPreviewVisible(!isPreviewVisible)}
                    >
                      {isJavaTemplate
                        ? "Java Console"
                        : `${isPreviewVisible ? "Hide" : "Show"} Preview`}
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem onClick={closeAllFiles}>
                      Close All Files
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          {/* Main Editor */}
          <div className="h-[calc(100vh-4rem)]">
            {openFiles.length > 0 ? (
              <div className="h-full flex flex-col">
                {/* File Tabs */}
                <div className="border-b bg-muted/30">
                  <Tabs
                    value={activeFileId || ""}
                    onValueChange={setActiveFileId}
                  >
                    <div className="flex items-center justify-between px-4 py-2">
                      <TabsList className="h-8 bg-transparent p-0">
                        {openFiles.map((file) => (
                          <TabsTrigger
                            key={file.id}
                            value={file.id}
                            className="relative h-8 px-3 data-[state=active]:bg-background data-[state=active]:shadow-sm group"
                          >
                            <div className="flex items-center gap-2">
                              <FileText className="size-3" />

                              <span>
                                {file.filename}.{file.fileExtension}
                              </span>

                              {file.hasUnsavedChanges && (
                                <span className="h-2 w-2 rounded-full bg-orange-500" />
                              )}

                              <span
                                className="ml-2 h-4 w-4 hover:bg-destructive hover:text-destructive-foreground rounded-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  closeFile(file.id);
                                }}
                              >
                                <X className="h-3 w-3" />
                              </span>
                            </div>
                          </TabsTrigger>
                        ))}
                      </TabsList>

                      {openFiles.length > 1 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={closeAllFiles}
                          className="h-6 px-2 text-xs"
                        >
                          Close All
                        </Button>
                      )}
                    </div>
                  </Tabs>
                </div>

                {/* Editor and Right Panel */}
                <div className="flex-1 min-h-0 flex flex-col">
                  <ResizablePanelGroup
                    direction="horizontal"
                    className="flex-1 min-h-0"
                  >
                    {/* Code Editor */}
                    <ResizablePanel
                      defaultSize={isRightPanelVisible ? 50 : 100}
                    >
                      <PlaygroundEditor
                        activeFile={activeFile}
                        content={activeFile?.content || ""}
                        onContentChange={(value) =>
                          activeFileId && updateFileContent(activeFileId, value)
                        }
                        suggestion={aiSuggestion.suggestion}
                        suggestionLoading={aiSuggestion.isLoading}
                        suggestionPosition={aiSuggestion.position}
                        onAcceptSuggestion={(editor, monaco) =>
                          aiSuggestion.acceptSuggestion(editor, monaco)
                        }
                        onRejectSuggestion={(editor) =>
                          aiSuggestion.rejectSuggestion(editor)
                        }
                        onTriggerSuggestion={(type, editor) =>
                          aiSuggestion.fetchSuggestion(
                            type,
                            editor,
                            activeFile
                              ? `${activeFile.filename}.${activeFile.fileExtension}`
                              : "unknown",
                          )
                        }
                      />
                    </ResizablePanel>

                    {/* Right Panel */}
                    {isRightPanelVisible && (
                      <>
                        <ResizableHandle />

                        <ResizablePanel defaultSize={50}>
                          <div className="h-full flex flex-col min-h-0 bg-background">
                            {/* Java Program Input */}
                            {isJavaTemplate && (
                              <div className="shrink-0 border-b p-4">
                                <div className="flex items-center justify-between mb-3">
                                  <div className="flex items-center gap-3">
                                    <div className="flex items-center justify-center size-9 rounded-lg bg-primary/10">
                                      <Terminal className="size-4 text-primary" />
                                    </div>

                                    <div>
                                      <h3 className="text-sm font-semibold">
                                        Program Input
                                      </h3>

                                      <p className="text-xs text-muted-foreground">
                                        Provide input for your program
                                      </p>
                                    </div>

                                    <span className="rounded-md border px-2 py-1 text-[10px] font-semibold text-muted-foreground">
                                      STDIN
                                    </span>
                                  </div>

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setJavaInput("")}
                                    disabled={!javaInput}
                                    className="h-8 gap-2 text-muted-foreground hover:text-destructive"
                                  >
                                    <Trash2 className="size-4" />
                                    Clear
                                  </Button>
                                </div>

                                {/* Input Area */}
                                <div className="rounded-lg border bg-muted/30 overflow-hidden focus-within:border-primary">
                                  <div className="flex items-center justify-between border-b px-3 py-2">
                                    <span className="text-xs font-medium text-muted-foreground">
                                      Input values
                                    </span>

                                    <span className="text-xs text-muted-foreground">
                                      Plain text
                                    </span>
                                  </div>

                                  <textarea
                                    value={javaInput}
                                    onChange={(e) =>
                                      setJavaInput(e.target.value)
                                    }
                                    placeholder={
                                      "Enter your input here...\nExample:\nVivek\n22"
                                    }
                                    spellCheck={false}
                                    rows={5}
                                    className="w-full min-h-[110px] resize-y bg-transparent p-3 font-mono text-sm leading-6 outline-none placeholder:text-muted-foreground/50"
                                    aria-label="Java program input"
                                  />

                                  <div className="flex items-center justify-between border-t px-3 py-2">
                                    <span className="text-xs text-muted-foreground">
                                      Each line represents an input value
                                    </span>

                                    <span className="text-xs text-muted-foreground">
                                      {javaInput.length} characters
                                    </span>
                                  </div>
                                </div>

                                <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                                  <Terminal className="size-3.5" />
                                  Input will be passed when you click Run.
                                </div>
                              </div>
                            )}

                            {/* Java Output Console */}
                            {isJavaTemplate ? (
                              <div className="flex-1 min-h-0 flex flex-col p-4">
                                <div className="flex items-center justify-between mb-3">
                                  <div className="flex items-center gap-2">
                                    <Terminal className="size-4 text-primary" />

                                    <h3 className="text-sm font-semibold">
                                      Output Console
                                    </h3>
                                  </div>

                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setJavaOutput("")}
                                  >
                                    <Trash2 className="size-4 mr-1" />
                                    Clear
                                  </Button>
                                </div>

                                <pre className="flex-1 min-h-0 overflow-auto rounded-lg border bg-muted/30 p-4 font-mono text-sm whitespace-pre-wrap">
                                  {javaOutput ||
                                    "Click Run to see your Java output here."}
                                </pre>
                              </div>
                            ) : (
                              /* HTML / CSS / JavaScript Preview */
                              <div className="flex-1 min-h-0">
                                <WebContainerPreview
                                  templateData={templateData!}
                                  templateType={playgroundData?.template}
                                  instance={instance}
                                  writeFileSync={writeFileSync}
                                  isLoading={containerLoading}
                                  error={containerError}
                                  serverUrl={serverUrl!}
                                  onTerminalReady={(callback) =>
                                    setWriteToTerminal(() => callback)
                                  }
                                  onCommandError={handleTerminalCommandError}
                                  forceResetup={false}
                                />
                              </div>
                            )}
                          </div>
                        </ResizablePanel>
                      </>
                    )}
                  </ResizablePanelGroup>
                </div>
              </div>
            ) : (
              <div className="flex flex-col h-full items-center justify-center text-muted-foreground gap-4">
                <FileText className="size-16 text-gray-300" />

                <div className="text-center">
                  <p className="text-lg font-medium">No Files Open</p>

                  <p className="text-sm text-gray-500">
                    Select a file from the sidebar to start editing
                  </p>
                </div>
              </div>
            )}
          </div>
        </SidebarInset>
      </>
    </TooltipProvider>
  );
};

export default Page;
