"use client";

import type { AiVetoInterpretation, RankedVenue } from "@middleground/shared";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Ban, Loader2, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { api, ApiClientError } from "@/lib/api";

interface VetoConfirmDialogProps {
  venue: RankedVenue | null;
  submitting: boolean;
  error: string | null;
  roomId?: string;
  sessionToken?: string;
  isDemoMode?: boolean;
  onCancel: () => void;
  onConfirm: (venueId: string, reason: string) => void;
}

export function VetoConfirmDialog({
  venue,
  submitting,
  error,
  roomId,
  sessionToken,
  isDemoMode = false,
  onCancel,
  onConfirm,
}: VetoConfirmDialogProps) {
  const [reason, setReason] = useState("");
  const [interpreting, setInterpreting] = useState(false);
  const [interpretation, setInterpretation] = useState<AiVetoInterpretation | null>(null);
  const [interpretError, setInterpretError] = useState<string | null>(null);

  const handleConfirm = () => {
    if (!venue) return;
    onConfirm(venue.venue.id, reason.trim());
  };

  const handleAnalyzeReason = async () => {
    if (!venue || !roomId || !sessionToken || reason.trim().length < 2) return;
    setInterpreting(true);
    setInterpretError(null);
    try {
      const result = await api.aiInterpretVeto(
        roomId,
        { venueId: venue.venue.id, reason: reason.trim() },
        sessionToken
      );
      setInterpretation(result);
    } catch (err) {
      setInterpretError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to analyze veto reason with AI."
      );
    } finally {
      setInterpreting(false);
    }
  };

  const handleClose = () => {
    setInterpretation(null);
    setInterpretError(null);
    onCancel();
  };

  return (
    <AnimatePresence>
      {venue ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={submitting ? undefined : handleClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            className="w-full max-w-md rounded-2xl border border-pink-400/30 bg-[#0d1324]/95 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-pink-400/30 bg-pink-500/15 text-pink-300">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-50">Veto {venue.venue.name}?</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    This venue will be excluded from the current eligible results, and the fairness
                    solver will immediately rerank remaining options for everyone in the room.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleClose}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Reason (optional)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setInterpretation(null);
                }}
                disabled={submitting}
                placeholder="e.g. Too noisy or visited recently"
                className="w-full rounded-xl border border-slate-700/80 bg-[#070b15]/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-pink-400 focus:outline-none disabled:opacity-50"
              />

              {!isDemoMode && roomId && sessionToken && reason.trim().length >= 2 ? (
                <button
                  type="button"
                  disabled={interpreting || submitting}
                  onClick={() => void handleAnalyzeReason()}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-cyan-300 hover:text-cyan-200 disabled:opacity-50"
                >
                  {interpreting ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  Analyze reason with AI (advisory only)
                </button>
              ) : null}

              {interpretation ? (
                <div className="rounded-xl border border-violet-400/25 bg-violet-500/10 p-2.5 text-xs text-slate-200">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                    Advisory interpretation · {interpretation.reasonCategory}
                  </p>
                  <p className="mt-1">{interpretation.summary}</p>
                  {interpretation.suggestedAdjustment ? (
                    <p className="mt-1 text-[11px] text-cyan-200">
                      Suggestion: {interpretation.suggestedAdjustment}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {interpretError ? (
                <p className="text-[11px] text-amber-200">{interpretError}</p>
              ) : null}
            </div>

            {error ? (
              <div className="mt-3 rounded-xl border border-pink-400/35 bg-pink-500/10 px-3 py-2 text-xs text-pink-200">
                {error}
              </div>
            ) : null}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={handleClose}
                className="mg-btn-secondary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-pink-900/30 transition hover:brightness-110 disabled:opacity-55"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Vetoing &amp; reranking...
                  </>
                ) : (
                  <>
                    <Ban className="h-3.5 w-3.5" />
                    Veto &amp; rerank
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
