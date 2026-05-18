export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
};

export type ChatRequest = {
  messages: { role: "user" | "assistant"; content: string }[];
  /** Base64-encoded patient context cached from a previous response. */
  patientContext?: string;
};
