"use client";

import { useRef, useState } from "react";
import { BotIcon, SendIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

type Turn = { role: "user" | "assistant"; text: string; error?: boolean };

const TOOL_LABELS: Record<string, string> = {
  check_availability: "Checking availability",
  search_inventory: "Searching inventory",
  get_dead_stock: "Looking for slow-moving stock",
};

const EXAMPLES = [
  "Which bridal lehengas are free next Saturday?",
  "What hasn't been rented in the last 60 days?",
  "ഏതൊക്കെ ആഭരണ സെറ്റുകൾ ലഭ്യമാണ്?",
];

/** One parsed server-sent event from `/api/copilot/chat`. */
type CopilotEvent = { event: string; data: Record<string, string> };

function parseEvents(buffer: string): { events: CopilotEvent[]; rest: string } {
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events = blocks.flatMap((block) => {
    const fields = Object.fromEntries(
      block.split("\n").map((line) => {
        const i = line.indexOf(": ");
        return [line.slice(0, i), line.slice(i + 2)];
      }),
    );
    try {
      return [{ event: fields.event, data: JSON.parse(fields.data) }];
    } catch {
      return [];
    }
  });
  return { events, rest };
}

/**
 * "Ask Rentque" — the AI assistant, in a side panel. Answers questions
 * about this business's stock and availability, in the user's language.
 * Read-only: it cannot change anything.
 */
export function CopilotPanel() {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const threadId = useRef<string | undefined>(undefined);
  const scroller = useRef<HTMLDivElement>(null);

  const scrollDown = () =>
    requestAnimationFrame(() =>
      scroller.current?.scrollTo({ top: scroller.current.scrollHeight }),
    );

  const updateAnswer = (fn: (turn: Turn) => Turn) =>
    setTurns((all) => [...all.slice(0, -1), fn(all[all.length - 1])]);

  async function ask(message: string) {
    if (!message.trim() || busy) return;
    setInput("");
    setBusy(true);
    setStatus("Thinking");
    setTurns((all) => [...all, { role: "user", text: message }, { role: "assistant", text: "" }]);
    scrollDown();
    try {
      const response = await fetch("/api/copilot/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, threadId: threadId.current }),
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message || "The assistant is unavailable right now.");
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const parsed = parseEvents(buffer + value);
        buffer = parsed.rest;
        for (const { event, data } of parsed.events) {
          if (event === "meta") threadId.current = data.thread_id;
          else if (event === "tool" && data.status === "started")
            setStatus(TOOL_LABELS[data.name] ?? "Working");
          else if (event === "token") {
            setStatus(null);
            updateAnswer((t) => ({ ...t, text: t.text + data.text }));
            scrollDown();
          } else if (event === "error")
            updateAnswer((t) => ({ ...t, text: data.message, error: true }));
        }
      }
    } catch (error) {
      updateAnswer((t) => ({
        ...t,
        text: error instanceof Error ? error.message : "Something went wrong.",
        error: true,
      }));
    } finally {
      setBusy(false);
      setStatus(null);
      scrollDown();
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" size="sm" className="h-8 gap-1.5" />}>
        <BotIcon className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Ask Rentque</span>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b p-4">
          <SheetTitle>Ask Rentque</SheetTitle>
          <SheetDescription>
            Ask about stock and availability in English, Malayalam or Arabic. It can only read,
            never change anything, and can make mistakes.
          </SheetDescription>
        </SheetHeader>

        <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          {turns.length === 0 ? (
            <div className="space-y-2">
              <p className="text-muted-foreground text-sm">Try asking:</p>
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => ask(example)}
                  className="hover:bg-muted block w-full rounded-lg border px-3 py-2 text-left text-sm"
                >
                  {example}
                </button>
              ))}
            </div>
          ) : (
            turns.map((turn, i) => (
              <div
                key={i}
                dir="auto"
                className={
                  turn.role === "user"
                    ? "bg-primary text-primary-foreground ml-8 rounded-2xl rounded-br-sm px-3 py-2 text-sm whitespace-pre-wrap"
                    : `mr-4 rounded-2xl rounded-bl-sm px-3 py-2 text-sm whitespace-pre-wrap ${
                        turn.error ? "bg-destructive/10 text-destructive" : "bg-muted"
                      }`
                }
              >
                {turn.text ||
                  (status ? (
                    <span className="text-muted-foreground flex items-center gap-2">
                      <Spinner className="size-3.5" /> {status}…
                    </span>
                  ) : null)}
              </div>
            ))
          )}
        </div>

        <form
          className="flex items-end gap-2 border-t p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
        >
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask(input);
              }
            }}
            maxLength={1000}
            rows={2}
            dir="auto"
            placeholder="Ask about your stock…"
            className="min-h-0 resize-none"
            aria-label="Message"
          />
          <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send">
            {busy ? <Spinner className="size-4" /> : <SendIcon className="size-4" />}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
