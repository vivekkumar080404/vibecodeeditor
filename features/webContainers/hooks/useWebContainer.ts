import { useState, useEffect, useCallback } from "react";
import { WebContainer } from "@webcontainer/api";
import { TemplateFolder } from "@/features/playground/types";

interface UseWebContainerProps {
  templateData: TemplateFolder;
}

interface UseWebContainerReturn {
  serverUrl: string | null;
  isLoading: boolean;
  error: string | null;
  instance: WebContainer | null;
  writeFileSync: (path: string, content: string) => Promise<void>;
  destroy: () => void;
}

// Keep one WebContainer instance and boot promise for the browser page.
let sharedInstance: WebContainer | null = null;
let bootPromise: Promise<WebContainer> | null = null;

function getWebContainer(): Promise<WebContainer> {
  if (sharedInstance) {
    return Promise.resolve(sharedInstance);
  }

  if (!bootPromise) {
    bootPromise = WebContainer.boot()
      .then((instance) => {
        sharedInstance = instance;
        return instance;
      })
      .catch((error) => {
        // Allow another attempt if boot failed.
        bootPromise = null;
        throw error;
      });
  }

  return bootPromise;
}

export const useWebContainer = ({
  templateData,
}: UseWebContainerProps): UseWebContainerReturn => {
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [instance, setInstance] = useState<WebContainer | null>(sharedInstance);

  useEffect(() => {
    let mounted = true;

    async function initializeWebContainer() {
      try {
        const webcontainerInstance = await getWebContainer();

        if (!mounted) return;

        setInstance(webcontainerInstance);
        setIsLoading(false);
        setError(null);
      } catch (err) {
        console.error("Failed to initialize WebContainer:", err);

        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to initialize WebContainer",
          );
          setIsLoading(false);
        }
      }
    }

    initializeWebContainer();

    return () => {
      // Do not teardown here.
      // React Strict Mode can run effect cleanup during development,
      // and the WebContainer must remain available for the next mount.
      mounted = false;
    };
  }, []);

  const writeFileSync = useCallback(
    async (path: string, content: string): Promise<void> => {
      if (!instance) {
        throw new Error("WebContainer instance is not available");
      }

      try {
        const pathParts = path.split("/");
        const folderPath = pathParts.slice(0, -1).join("/");

        if (folderPath) {
          await instance.fs.mkdir(folderPath, { recursive: true });
        }

        await instance.fs.writeFile(path, content);
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Failed to write file";

        console.error(`Failed to write file at ${path}:`, err);

        throw new Error(`Failed to write file at ${path}: ${errorMessage}`);
      }
    },
    [instance],
  );

  const destroy = useCallback(() => {
    if (sharedInstance) {
      sharedInstance.teardown();
      sharedInstance = null;
      bootPromise = null;
    }

    setInstance(null);
    setServerUrl(null);
  }, []);

  return {
    serverUrl,
    isLoading,
    error,
    instance,
    writeFileSync,
    destroy,
  };
};
