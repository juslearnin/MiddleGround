"use client";

import type { AiMediatorMessage, RankedVenue } from "@middleground/shared";
import { motion } from "framer-motion";
import { AlertCircle, Bot, Loader2, Send, Sparkles } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiClientError } from "@/lib/api";

interface MediatorPanelProps {
  selectedVenue: RankedVenue | null;
  topVenue: RankedVenue | null;
  vetoedCount: number;
  warnings: string[];
  isProcessing: boolean;
  lastVetoMessage: string | null;
  roomId?: string;
  roomVersion?: number;
  sessionToken?: string;
  isDemoMode?: boolean;
}

const SUGGESTED_QUESTIONS = [
  "Why is this venue ranked first?",
  "Who is compromising the most?",
  "Compare the top two venues",
];

export function MediatorPanel({
  selectedVenue,
  topVenue,
  vetoedCount,
  warnings,
  isProcessing,
  lastVetoMessage,
  roomId,
  roomVersion,
  sessionToken,
  isDemoMode = false,
}: MediatorPanelProps) {
  const focus = selectedVenue ?? topVenue;

  const [messages, setMessages] = useState<AiMediatorMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [staleWarning, setStaleWarning] = useState<string | null>(null);

  useEffect(() => {
    if (isDemoMode || !roomId || !sessionToken) {
      setAiAvailable(false);
      return;
    }

    let active = true;
    api
      .aiStatus(roomId, sessionToken)
      .then((res) => {
        if (active) setAiAvailable(res.configured);
      })
      .catch(() => {
        if (active) setAiAvailable(false);
      });

    api
      .aiHistory(roomId, sessionToken)
      .then((res) => {
        if (active) setMessages(res.messages);
      })
      .catch(() => {
        // Leave empty when unavailable.
      });

    return () => {
      active = false;
    };
  }, [isDemoMode, roomId, sessionToken]);

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !roomId || !sessionToken || isDemoMode) return;

    setSending(true);
    setChatError(null);
    setStaleWarning(null);

    const optimisticUser: AiMediatorMessage = {
      id: `local-${Date.now()}`,
      role: "user",
      content: trimmed,
      roomVersion: roomVersion ?? 1,
      createdAt: Date.now(),
      groundedSources: [],
      suggestedActions: [],
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setQuestion("");

    try {
      const response = await api.aiChat(
        roomId,
        { message: trimmed, expectedRoomVersion: roomVersion },
        sessionToken
      );
      setMessages((prev) => [...prev, response.reply]);
      setStaleWarning(response.staleContextWarning);
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Unable to reach the AI Mediator right now.";
      setChatError(message);
      if (err instanceof ApiClientError && err.code === "AI_UNAVAILABLE") {
        setAiAvailable(false);
      }
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(question);
  };

  return (
    <div className="mg-glass flex flex-col rounded-2xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-500/25 to-cyan-500/20 text-violet-200">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">AI Mediator</h3>
            <p className="text-[11px] text-slate-400">
              {isProcessing || sending
                ? "Analyzing authoritative room state..."
                : aiAvailable
                  ? "Gemini grounded in solver output"
                  : "Deterministic solver summaries"}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
            isProcessing || sending
              ? "border border-cyan-400/30 bg-cyan-500/15 text-cyan-200"
              : aiAvailable
                ? "border border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
                : "border border-slate-700 bg-slate-800/80 text-slate-300"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isProcessing || sending
                ? "animate-pulse bg-cyan-300"
                : aiAvailable
                  ? "bg-emerald-400"
                  : "bg-amber-400"
            }`}
          />
          {isProcessing || sending ? "Active" : aiAvailable ? "Live AI" : "Offline"}
        </span>
      </div>

      <div className="mt-4 space-y-2.5">
        {lastVetoMessage ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-pink-400/25 bg-pink-500/10 p-3 text-xs leading-relaxed text-pink-100"
          >
            <p className="font-semibold text-pink-200">Veto &amp; Rerank Update</p>
            <p className="mt-1">{lastVetoMessage}</p>
          </motion.div>
        ) : null}

        {focus ? (
          <motion.div
            key={focus.venue.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-violet-400/25 bg-[#070b15]/85 p-3.5 text-xs leading-relaxed text-slate-300"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                <Bot className="h-3.5 w-3.5" />
                Trade-off Summary
              </span>
              <span className="flex h-4 items-center gap-0.5" aria-hidden="true">
                {[0, 0.15, 0.3, 0.45].map((delay) => (
                  <span
                    key={delay}
                    className={`w-0.5 rounded-full bg-gradient-to-t from-violet-400 to-cyan-300 ${
                      isProcessing || sending ? "mg-voice-bar h-3.5" : "h-2 opacity-60"
                    }`}
                    style={isProcessing || sending ? { animationDelay: `${delay}s` } : undefined}
                  />
                ))}
              </span>
            </div>
            <p>{focus.explanation}</p>
            {focus.preferencePenaltyBreakdown.softPreferenceNotes.length > 0 ? (
              <ul className="mt-2 space-y-1 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                {focus.preferencePenaltyBreakdown.softPreferenceNotes.slice(0, 3).map((note) => (
                  <li key={note}>• {note}</li>
                ))}
              </ul>
            ) : null}
          </motion.div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-700/80 bg-[#070b15]/60 p-4 text-xs text-slate-400">
            No venue rankings yet. Run discovery or load the Bengaluru demo to inspect solver-grounded
            explanations.
          </div>
        )}

        {/* Conversational history */}
        {messages.length > 0 ? (
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                  msg.role === "user"
                    ? "ml-6 border border-cyan-400/25 bg-cyan-500/10 text-cyan-100"
                    : "mr-3 border border-violet-400/25 bg-violet-500/10 text-slate-100"
                }`}
              >
                <p>{msg.content}</p>
                <p className="mt-1 text-[10px] text-slate-400">
                  {msg.role === "user" ? "You" : "Mediator"} · v{msg.roomVersion}
                  {msg.groundedSources.length > 0
                    ? ` · ${msg.groundedSources.slice(0, 2).join(", ")}`
                    : ""}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        {staleWarning ? (
          <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            {staleWarning}
          </div>
        ) : null}

        {chatError ? (
          <div className="flex items-start gap-2 rounded-xl border border-pink-400/30 bg-pink-500/10 px-3 py-2 text-[11px] text-pink-200">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{chatError}</span>
          </div>
        ) : null}

        {/* Suggested prompts + input */}
        {!isDemoMode && roomId && sessionToken && aiAvailable ? (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendQuestion(prompt)}
                  className="rounded-lg border border-slate-700/80 bg-[#070b15]/80 px-2.5 py-1 text-[10px] text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={sending}
                placeholder="Ask about fairness or trade-offs..."
                className="flex-1 rounded-xl border border-slate-700/80 bg-[#070b15]/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={sending || !question.trim()}
                className="mg-btn-primary inline-flex items-center justify-center rounded-xl px-3 py-2"
                aria-label="Send message to AI Mediator"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
              </button>
            </form>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">
            {isDemoMode
              ? "Create a live room with GEMINI_API_KEY configured on the server to chat with the Gemini AI Mediator."
              : "AI chat is unavailable (configure GEMINI_API_KEY on the backend). Core room fairness ranking remains fully active."}
          </p>
        )}

        {vetoedCount > 0 ? (
          <p className="text-[11px] text-slate-400">
            {vetoedCount} venue{vetoedCount === 1 ? "" : "s"} currently excluded by group veto.
          </p>
        ) : null}

        {warnings.length > 0 ? (
          <div className="rounded-xl border border-amber-400/20 bg-amber-500/8 p-2.5 text-[11px] text-amber-200">
            {warnings[0]}
          </div>
        ) : null}
      </div>
    </div>
  );
}
