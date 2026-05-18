"use client";

import {
  useRef,
  useEffect,
  useState,
  type KeyboardEvent,
  type FormEvent,
} from "react";
import { Bot, SendHorizontal, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChat } from "@/hooks/use-chat";
import { ChatBubble } from "./chat-bubble";

const SUGGESTIONS = [
  "What are my current medications?",
  "Explain my conditions",
  "Am I up to date on vaccines?",
  "Any drug interactions I should know about?",
];

export function ChatPanel({ onClose }: { onClose: () => void }) {
  const { messages, isLoading, sendMessage, stopStreaming } = useChat();
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-focus textarea on mount
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput("");
    sendMessage(trimmed);

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSuggestion = (text: string) => {
    sendMessage(text);
  };

  // Auto-resize textarea
  const handleInput = (value: string) => {
    setInput(value);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 96)}px`;
    }
  };

  return (
    <div className="fixed inset-3 z-50 flex flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[calc(100vh-100px)] sm:max-h-[720px] sm:w-[400px]">
      {/* Header */}
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <div className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Bot className="size-4" />
        </div>
        <div className="flex-1">
          <h3 className="text-sm font-semibold leading-none">
            Medical Assistant
          </h3>
          <p className="text-muted-foreground text-[11px]">
            Powered by your health records
          </p>
        </div>
        <Button variant="ghost" size="icon-xs" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted">
              <Bot className="text-muted-foreground size-6" />
            </div>
            <div>
              <p className="text-sm font-medium">
                Hi! I&apos;m your medical assistant.
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                Ask me anything about your health records, medications, or
                general health questions.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              {SUGGESTIONS.map((text) => (
                <button
                  key={text}
                  type="button"
                  onClick={() => handleSuggestion(text)}
                  className="rounded-full border px-2.5 py-1 text-xs transition-colors hover:bg-muted"
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => <ChatBubble key={msg.id} message={msg} />)
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-end gap-2 border-t px-3 py-2.5"
      >
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => handleInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask about your health..."
          rows={1}
          className="border-input bg-background placeholder:text-muted-foreground flex-1 resize-none rounded-lg border px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
        />
        {isLoading ? (
          <Button
            type="button"
            variant="destructive"
            size="icon"
            onClick={stopStreaming}
            title="Stop generating"
          >
            <Square className="size-3.5" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim()}
            title="Send message"
          >
            <SendHorizontal className="size-4" />
          </Button>
        )}
      </form>
    </div>
  );
}
