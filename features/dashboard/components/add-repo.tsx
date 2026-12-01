"use client";

import { useState } from "react";
import { SaveUpdatedCode } from "@/features/playground/components/actions";
import {
  TemplateFolder,
  TemplateItem,
} from "@/features/playground/libs/path-to-json";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createPlayground } from "../actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ArrowDown } from "lucide-react";
import Image from "next/image";

const convertFilesToTemplate = (
  files: { path: string; content: string }[],
): TemplateFolder => {
  const root: TemplateFolder = {
    folderName: "Root",
    items: [],
  };

  files.forEach((file) => {
    const parts = file.path.split("/");
    let currentFolder = root;

    parts.forEach((part, index) => {
      const isFile = index === parts.length - 1;

      if (isFile) {
        const lastDotIndex = part.lastIndexOf(".");
        const filename =
          lastDotIndex > 0 ? part.substring(0, lastDotIndex) : part;
        const fileExtension =
          lastDotIndex > 0 ? part.substring(lastDotIndex + 1) : "";

        currentFolder.items.push({
          filename,
          fileExtension,
          content: file.content,
        });
      } else {
        let folder = currentFolder.items.find(
          (item): item is TemplateFolder =>
            "folderName" in item && item.folderName === part,
        );

        if (!folder) {
          folder = {
            folderName: part,
            items: [],
          };

          currentFolder.items.push(folder);
        }

        currentFolder = folder;
      }
    });
  });

  return root;
};

const AddRepo = () => {
  const [open, setOpen] = useState(false);
  const [repoUrl, setRepoUrl] = useState("");

  const router = useRouter();
  const [isImporting, setIsImporting] = useState(false);

  const handleImportRepository = async () => {
    if (!repoUrl.trim()) {
      toast.error("Please enter a GitHub repository URL");
      return;
    }

    try {
      setIsImporting(true);

      const response = await fetch("/api/github/repository", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ repoUrl }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to import repository");
      }

      if (!result.files || result.files.length === 0) {
        throw new Error("No files found in this repository");
      }

      // Convert GitHub files into your existing TemplateFolder structure
      const templateData = convertFilesToTemplate(result.files);

      // Create a new playground
      const playground = await createPlayground({
        title: result.repository.split("/").pop() || "Imported Repository",
        template: "REACT",
        description: `Imported from GitHub: ${result.repository}`,
      });

      if (!playground?.id) {
        throw new Error("Failed to create playground");
      }

      // Save imported files into the database
      const savedData = await SaveUpdatedCode(playground.id, templateData);

      if (!savedData) {
        throw new Error("Failed to save repository files");
      }

      toast.success("Repository imported successfully!");

      setOpen(false);
      setRepoUrl("");

      router.push(`/playground/${playground.id}`);
    } catch (error) {
      console.error("Repository import error:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to import repository",
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      <div
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            setOpen(true);
          }
        }}
        role="button"
        tabIndex={0}
        className="group px-6 py-6 flex flex-row justify-between items-center border rounded-lg bg-muted cursor-pointer 
        transition-all duration-300 ease-in-out
        hover:bg-background hover:border-[#E93F3F] hover:scale-[1.02]
        shadow-[0_2px_10px_rgba(0,0,0,0.08)]
        hover:shadow-[0_10px_30px_rgba(233,63,63,0.15)]"
      >
        <div className="flex flex-row justify-center items-start gap-4">
          <Button
            variant="outline"
            className="flex justify-center items-center bg-white group-hover:bg-[#fff8f8] group-hover:border-[#E93F3F] group-hover:text-[#E93F3F] transition-colors duration-300"
            size="icon"
            type="button"
          >
            <ArrowDown
              size={30}
              className="transition-transform duration-300 group-hover:translate-y-1"
            />
          </Button>

          <div className="flex flex-col">
            <h1 className="text-xl font-bold text-[#e93f3f]">
              Open Github Repository
            </h1>
            <p className="text-sm text-muted-foreground max-w-[220px]">
              Work with your repositories in our editor
            </p>
          </div>
        </div>

        <div className="relative overflow-hidden">
          <Image
            src="/github.svg"
            alt="Open GitHub repository"
            width={150}
            height={150}
            className="transition-transform duration-300 group-hover:scale-110"
          />
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import GitHub Repository</DialogTitle>
            <DialogDescription>
              Enter your GitHub repository URL to open it in your editor.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">GitHub Repository URL</label>

            <input
              type="url"
              placeholder="https://github.com/username/repository"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              className="w-full h-10 rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-[#E93F3F]"
            />
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              type="button"
            >
              Cancel
            </Button>

            <Button
              disabled={!repoUrl.trim() || isImporting}
              type="button"
              onClick={handleImportRepository}
              className="bg-[#E93F3F] hover:bg-[#d83232] text-white"
            >
              {isImporting ? "Importing..." : "Import Repository"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default AddRepo;
