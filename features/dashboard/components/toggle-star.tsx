
"use client";

import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ToggleStarProps {
  isMarked: boolean;
  onToggle: () => Promise<void>;
}

const ToggleStar = ({ isMarked, onToggle }: ToggleStarProps) => {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onToggle}
    >
      <Star
        className="h-4 w-4 mr-2"
        fill={isMarked ? "currentColor" : "none"}
      />
      {isMarked ? "Remove from Favorites" : "Add to Favorites"}
    </Button>
  );
};

export default ToggleStar;
