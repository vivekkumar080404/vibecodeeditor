import { useState, useRef, useCallback, useEffect } from "react";

interface AISuggestionsState {
  suggestion: string | null;
  isLoading: boolean;
  position: { line: number; column: number } | null;
  decoration: string[];
  isEnabled: boolean;
}

interface UseAISuggestionsReturn extends AISuggestionsState {
  toggleEnabled: () => void;
  fetchSuggestion: (
    type: string,
    editor: any,
    fileName?: string,
  ) => Promise<void>;
  acceptSuggestion: (editor: any, monaco: any) => void;
  rejectSuggestion: (editor: any) => void;
  clearSuggestion: (editor: any) => void;
}

export const useAISuggestions = (): UseAISuggestionsReturn => {
  const [state, setState] = useState<AISuggestionsState>({
    suggestion: null,
    isLoading: false,
    position: null,
    decoration: [],
    isEnabled: true,
  });

  const requestIdRef = useRef(0);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRequestKeyRef = useRef<string | null>(null);

  const toggleEnabled = useCallback(() => {
    setState((prev) => {
      const nextEnabled = !prev.isEnabled;

      if (!nextEnabled) {
        abortControllerRef.current?.abort();
        requestIdRef.current++;
      }

      return {
        ...prev,
        isEnabled: nextEnabled,
        suggestion: null,
        position: null,
        isLoading: false,
      };
    });
  }, []);

  const fetchSuggestion = useCallback(
    async (type: string, editor: any, fileName?: string) => {
      if (!state.isEnabled || !editor) return;

      const model = editor.getModel();
      const cursorPosition = editor.getPosition();

      if (!model || !cursorPosition) return;

      // Do not request AI suggestions for an empty file
      const fileContent = model.getValue();

      if (!fileContent.trim()) {
        abortControllerRef.current?.abort();
        requestIdRef.current++;
        activeRequestKeyRef.current = null;

        setState((prev) => ({
          ...prev,
          suggestion: null,
          position: null,
          isLoading: false,
        }));

        return;
      }

      // Prevent duplicate requests for the same editor content and cursor position
      const requestKey = `${model.getVersionId()}-${cursorPosition.lineNumber}-${cursorPosition.column}`;

      if (
        activeRequestKeyRef.current === requestKey &&
        abortControllerRef.current
      ) {
        return;
      }

      // Cancel the previous request
      abortControllerRef.current?.abort();

      const controller = new AbortController();
      abortControllerRef.current = controller;
      activeRequestKeyRef.current = requestKey;

      const requestId = ++requestIdRef.current;

      const line = cursorPosition.lineNumber;
      const column = cursorPosition.column;
      const modelVersion = model.getVersionId();

      setState((prev) => ({
        ...prev,
        suggestion: null,
        position: null,
        isLoading: true,
      }));

      try {
        const payload = {
          fileContent: fileContent,
          cursorLine: line,
          cursorColumn: column,
          suggestionType: type,
          fileName: fileName || "unknown",
        };

        const response = await fetch("/api/code-suggestion", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errorData = await response.text();

          console.error("AI API Error Details:", errorData);

          throw new Error(`API error: ${response.status} - ${errorData}`);
        }

        const data = await response.json();

        // Ignore old or cancelled requests
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }

        // Ignore response if editor content changed
        if (
          editor.getModel() !== model ||
          model.getVersionId() !== modelVersion
        ) {
          return;
        }

        // Ignore response if cursor moved
        const currentPosition = editor.getPosition();

        if (
          !currentPosition ||
          currentPosition.lineNumber !== line ||
          currentPosition.column !== column
        ) {
          return;
        }

        const suggestionText =
          typeof data.suggestion === "string" ? data.suggestion.trim() : "";

        setState((prev) => ({
          ...prev,
          suggestion: suggestionText || null,
          position: suggestionText ? { line, column } : null,
          isLoading: false,
        }));
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        console.error("Error fetching AI suggestion:", error);

        if (requestId === requestIdRef.current) {
          setState((prev) => ({
            ...prev,
            suggestion: null,
            position: null,
            isLoading: false,
          }));
        }
      } finally {
        if (requestId === requestIdRef.current) {
          activeRequestKeyRef.current = null;
          abortControllerRef.current = null;

          setState((prev) => ({
            ...prev,
            isLoading: false,
          }));
        }
      }
    },
    [state.isEnabled],
  );

  const acceptSuggestion = useCallback((editor: any, _monaco: any) => {
    setState((prev) => {
      if (editor && prev.decoration.length > 0) {
        editor.deltaDecorations(prev.decoration, []);
      }

      return {
        ...prev,
        suggestion: null,
        position: null,
        decoration: [],
        isLoading: false,
      };
    });
  }, []);

  const rejectSuggestion = useCallback((editor: any) => {
    setState((currentState) => {
      if (editor && currentState.decoration.length > 0) {
        editor.deltaDecorations(currentState.decoration, []);
      }
      return {
        ...currentState,
        suggestion: null,
        position: null,
        decoration: [],
      };
    });
  }, []);

  const clearSuggestion = useCallback((editor: any) => {
    setState((currentState) => {
      if (editor && currentState.decoration.length > 0) {
        editor.deltaDecorations(currentState.decoration, []);
      }
      return {
        ...currentState,
        suggestion: null,
        position: null,
        decoration: [],
      };
    });
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  return {
    ...state,
    toggleEnabled,
    fetchSuggestion,
    acceptSuggestion,
    rejectSuggestion,
    clearSuggestion,
  };
};
