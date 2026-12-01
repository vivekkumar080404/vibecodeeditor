
"use client";

import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";

export function PlaygroundThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  const isDark = resolvedTheme === "dark";

  return (
    <button
      onClick={() =>
        setTheme(isDark ? "light" : "dark")
      }
      className="flex items-center justify-center rounded-md p-2 hover:bg-accent"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
