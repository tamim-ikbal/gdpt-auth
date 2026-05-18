"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatPanel } from "./chat-panel";

export function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {isOpen ? (
        <ChatPanel onClose={() => setIsOpen(false)} />
      ) : (
        <Button
          onClick={() => setIsOpen(true)}
          variant="default"
          className="fixed right-6 bottom-6 z-50 size-14 rounded-full shadow-lg"
          aria-label="Open medical assistant chat"
        >
          <MessageCircle className="size-6" />
        </Button>
      )}
    </>
  );
}
