"use client";

import type { AiPreferenceParseResult, ParsedConstraint } from "@middleground/shared";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Check, HelpCircle, Loader2, Pencil, Sparkles, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, ApiClientError } from "@/lib/api";
import { parseRawConstraintLocally } from "@/lib/parseConstraintHelper";

interface PreferenceEditorProps {
  initialValue: string;
  roomId: string;
  sessionToken: string;
  onConfirm: (rawConstraint: string, parsedConstraint: ParsedConstraint | null) => Promise<void>;
}

export function PreferenceEditor({
  initialValue,
  roomId,
  sessionToken,
  onConfirm,
}: PreferenceEditorProps) {
  const [rawInput, setRawInput] = useState(initialValue);
  const [clarificationReply, setClarificationReply] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [aiUnavailable, setAiUnavailable] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [review, setReview] = useState<AiPreferenceParseResult | null>(null);
  const [editingFields, setEditingFields] = useState(false);
  const [editable, setEditable] = useState<ParsedConstraint | null>(null);

  const localPreview = parseRawConstraintLocally(rawInput);

  const runAiParse = async (textToParse: string) => {
    const trimmed = textToParse.trim();
    if (trimmed.length < 2) {
      setParseError("Describe your preference in at least a few words.");
      return;
    }

    setParsing(true);
    setParseError(null);
    setFeedback(null);

    try {
      const result = await api.aiParsePreferences(
        roomId,
        { rawConstraint: trimmed },
        sessionToken
      );
      setReview(result);
      setEditable({
        dietary: [...result.parsedConstraint.dietary],
        maxBudgetINR: result.parsedConstraint.maxBudgetINR,
        vibeAvoid: [...result.parsedConstraint.vibeAvoid],
        vibePrefer: [...result.parsedConstraint.vibePrefer],
        maxTravelMinutes: result.parsedConstraint.maxTravelMinutes,
      });
      setEditingFields(false);
      setAiUnavailable(false);
      setClarificationReply("");
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "AI_UNAVAILABLE") {
        setAiUnavailable(true);
        setParseError(
          "AI parsing is currently unavailable (GEMINI_API_KEY not configured). You can still save preferences directly using the deterministic editor below."
        );
      } else {
        setParseError(
          err instanceof Error ? err.message : "Could not parse preferences with AI."
        );
      }
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmReviewed = async () => {
    if (!editable) return;
    setSaving(true);
    setFeedback(null);
    try {
      await onConfirm(rawInput.trim(), editable);
      setReview(null);
      setEditable(null);
      setEditingFields(false);
      setFeedback("Confirmed preferences saved and room reranked.");
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Failed to save preferences.");
    } finally {
      setSaving(false);
    }
  };

  const handleDirectSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setParseError(null);
    try {
      await onConfirm(rawInput.trim(), localPreview);
      setFeedback("Preferences saved and room synced.");
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Failed to save preferences.");
    } finally {
      setSaving(false);
    }
  };

  const handleClarifyRetry = () => {
    if (!clarificationReply.trim()) return;
    const combined = `${rawInput.trim()} — Clarification: ${clarificationReply.trim()}`;
    setRawInput(combined.slice(0, 500));
    void runAiParse(combined.slice(0, 500));
  };

  return (
    <div className="mt-4 space-y-3 border-t border-slate-800/80 pt-4">
      <form onSubmit={handleDirectSave} className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium text-slate-300">
            Update your preferences
          </label>
          <span className="text-[10px] text-slate-500">
            {rawInput.length}/500
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={rawInput}
            maxLength={500}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="e.g. Quiet vegetarian cafe under ₹500, avoid loud places, max 35 mins"
            className="flex-1 rounded-xl border border-slate-700/80 bg-[#070b15]/90 px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
          />
          <button
            type="button"
            disabled={parsing || saving || rawInput.trim().length < 2}
            onClick={() => void runAiParse(rawInput)}
            className="mg-btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            {parsing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {parsing ? "Parsing..." : "Parse with AI"}
          </button>
          <button
            type="submit"
            disabled={saving || parsing}
            className="mg-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Save &amp; Rerank
          </button>
        </div>

        {!review && localPreview ? (
          <p className="text-[10px] text-slate-500">
            Local preview:{" "}
            {[
              ...localPreview.dietary,
              localPreview.maxBudgetINR ? `≤₹${localPreview.maxBudgetINR}` : null,
              localPreview.maxTravelMinutes ? `≤${localPreview.maxTravelMinutes}m` : null,
              ...localPreview.vibePrefer,
              ...localPreview.vibeAvoid.map((v) => `avoid:${v}`),
            ]
              .filter(Boolean)
              .join(" · ") || "none detected"}
          </p>
        ) : null}
      </form>

      {parseError ? (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            aiUnavailable
              ? "border-amber-400/25 bg-amber-500/10 text-amber-200"
              : "border-pink-400/30 bg-pink-500/10 text-pink-200"
          }`}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{parseError}</span>
        </div>
      ) : null}

      {feedback ? <p className="text-xs text-emerald-300">{feedback}</p> : null}

      {/* Review & Confirm AI Interpretation Panel */}
      <AnimatePresence>
        {review && editable ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="space-y-3 rounded-2xl border border-violet-400/35 bg-[#090f20]/95 p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-200">
                    <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                    Review AI Interpretation
                  </span>
                  <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] capitalize text-slate-300">
                    Confidence: {review.confidence}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300">{review.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReview(null);
                  setEditable(null);
                }}
                className="rounded p-1 text-slate-400 hover:text-white"
                aria-label="Discard interpretation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/8 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  Hard Constraints (Mandatory)
                </p>
                {review.hardConstraints.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-xs text-slate-200">
                    {review.hardConstraints.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-400">None identified</p>
                )}
              </div>

              <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/8 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                  Soft Preferences (Negotiable)
                </p>
                {review.softPreferences.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-xs text-slate-200">
                    {review.softPreferences.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-400">None identified</p>
                )}
              </div>
            </div>

            {/* Optional editable structured overrides */}
            {editingFields ? (
              <div className="grid gap-2.5 rounded-xl border border-slate-800 bg-[#070b15]/80 p-3 text-xs sm:grid-cols-2">
                <div>
                  <label className="text-[10px] text-slate-400">Max budget (INR)</label>
                  <input
                    type="number"
                    min={1}
                    value={editable.maxBudgetINR ?? ""}
                    onChange={(e) =>
                      setEditable({
                        ...editable,
                        maxBudgetINR: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="None"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">Max travel (minutes, soft)</label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={editable.maxTravelMinutes ?? ""}
                    onChange={(e) =>
                      setEditable({
                        ...editable,
                        maxTravelMinutes: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="None"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">Dietary (comma-separated)</label>
                  <input
                    type="text"
                    value={editable.dietary.join(", ")}
                    onChange={(e) =>
                      setEditable({
                        ...editable,
                        dietary: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">Preferred vibes (comma-separated)</label>
                  <input
                    type="text"
                    value={editable.vibePrefer.join(", ")}
                    onChange={(e) =>
                      setEditable({
                        ...editable,
                        vibePrefer: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </div>
              </div>
            ) : null}

            {/* Ambiguity & clarification loop */}
            {review.clarificationQuestions.length > 0 ? (
              <div className="space-y-2 rounded-xl border border-amber-400/25 bg-amber-500/8 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200">
                  <HelpCircle className="h-3.5 w-3.5" />
                  Clarification requested
                </p>
                <ul className="space-y-0.5 text-xs text-amber-100">
                  {review.clarificationQuestions.map((q) => (
                    <li key={q}>• {q}</li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={clarificationReply}
                    onChange={(e) => setClarificationReply(e.target.value)}
                    placeholder="Reply to clarify (e.g. under ₹500)"
                    className="flex-1 rounded-lg border border-amber-400/30 bg-[#070b15]/90 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    disabled={parsing || !clarificationReply.trim()}
                    onClick={handleClarifyRetry}
                    className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-50"
                  >
                    Re-parse
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingFields((prev) => !prev)}
                className="mg-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <Pencil className="h-3.5 w-3.5" />
                {editingFields ? "Hide editor" : "Edit interpretation"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmReviewed()}
                className="mg-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                Confirm preferences
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
