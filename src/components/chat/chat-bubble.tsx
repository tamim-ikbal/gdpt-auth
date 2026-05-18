"use client";

import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/chat";
import { Bot } from "lucide-react";
import Markdown from "react-markdown";

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="size-1.5 animate-pulse rounded-full bg-current" />
      <span className="size-1.5 animate-pulse rounded-full bg-current [animation-delay:150ms]" />
      <span className="size-1.5 animate-pulse rounded-full bg-current [animation-delay:300ms]" />
    </span>
  );
}

function AssistantContent({ content }: { content: string }) {
  return (
    <Markdown
      components={{
        // Headings
        h1: ({ children }) => (
          <h3 className="mb-1 mt-2 text-sm font-bold first:mt-0">{children}</h3>
        ),
        h2: ({ children }) => (
          <h3 className="mb-1 mt-2 text-sm font-bold first:mt-0">{children}</h3>
        ),
        h3: ({ children }) => (
          <h4 className="mb-1 mt-2 text-sm font-semibold first:mt-0">
            {children}
          </h4>
        ),
        // Paragraphs
        p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
        // Bold & italic
        strong: ({ children }) => (
          <strong className="font-semibold">{children}</strong>
        ),
        em: ({ children }) => <em className="italic">{children}</em>,
        // Lists
        ul: ({ children }) => (
          <ul className="mb-2 ml-4 list-disc space-y-0.5 last:mb-0">
            {children}
          </ul>
        ),
        ol: ({ children }) => (
          <ol className="mb-2 ml-4 list-decimal space-y-0.5 last:mb-0">
            {children}
          </ol>
        ),
        li: ({ children }) => <li>{children}</li>,
        // Inline code
        code: ({ children }) => (
          <code className="rounded bg-black/10 px-1 py-0.5 text-xs dark:bg-white/10">
            {children}
          </code>
        ),
        // Code blocks
        pre: ({ children }) => (
          <pre className="mb-2 overflow-x-auto rounded bg-black/10 p-2 text-xs last:mb-0 dark:bg-white/10">
            {children}
          </pre>
        ),
        // Links
        a: ({ href, children }) => (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
          >
            {children}
          </a>
        ),
        // Blockquotes
        blockquote: ({ children }) => (
          <blockquote className="mb-2 border-l-2 border-current/30 pl-2 italic last:mb-0">
            {children}
          </blockquote>
        ),
        // Horizontal rules
        hr: () => <hr className="my-2 border-current/20" />,
      }}
    >
      {content}
    </Markdown>
  );
}

export function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  return (
    <div
      className={cn("flex gap-2", isUser ? "justify-end" : "justify-start")}
    >
      {!isUser && (
        <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Bot className="size-3.5" />
        </div>
      )}

      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed",
          isUser
            ? "rounded-br-md bg-primary text-primary-foreground"
            : "rounded-bl-md bg-muted text-foreground",
        )}
      >
        {message.isStreaming && !message.content ? (
          <TypingDots />
        ) : isUser ? (
          <span className="whitespace-pre-wrap break-words">
            {message.content}
          </span>
        ) : (
          <div className="break-words">
            <AssistantContent content={message.content} />
            {message.isStreaming && (
              <span className="ml-0.5 inline-block animate-pulse">|</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
