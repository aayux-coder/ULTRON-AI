import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ExternalLink,
  Loader2,
  Mail,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  GmailMessageDetail,
  GoogleCalendarEvent,
  YouTubeVideoItem,
} from '../../types/ultron';

/* =====================================================
   1. Calendar Create / Edit Confirmation Modal
   ===================================================== */
export interface CalendarDraftInput {
  eventId?: string;
  summary: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  description: string;
  attendeeEmail: string;
}

interface CalendarConfirmModalProps {
  draft: CalendarDraftInput | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (finalDraft: CalendarDraftInput) => void;
}

export const CalendarConfirmModal: React.FC<CalendarConfirmModalProps> = ({
  draft,
  isSubmitting,
  onClose,
  onConfirm,
}) => {
  const [form, setForm] = useState<CalendarDraftInput | null>(draft);

  useEffect(() => {
    setForm(draft);
  }, [draft]);

  if (!draft || !form) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/10 pb-3 dark:border-white/15">
          <h3 className="font-pixel flex items-center gap-2 text-lg text-neutral-950 dark:text-white">
            <Calendar className="h-4 w-4 text-[#c8b6ff]" />
            {form.eventId ? 'Confirm Calendar Update' : 'Confirm New Calendar Event'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-500 hover:bg-black/10 dark:text-neutral-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(form);
          }}
          className="mt-4 space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Event Title *
            </label>
            <input
              type="text"
              required
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              className="w-full rounded-xl border border-black/15 bg-white/85 px-3.5 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Date *
              </label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Start *
              </label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                End *
              </label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Attendee Email (optional)
              </label>
              <input
                type="email"
                value={form.attendeeEmail}
                onChange={(e) => setForm({ ...form, attendeeEmail: e.target.value })}
                placeholder="colleague@example.com"
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Location (optional)
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Room or link"
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Notes
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-black/10 pt-4 dark:border-white/15">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-black/15 px-4 py-2 text-xs font-medium text-neutral-700 dark:border-white/16 dark:text-neutral-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-semibold text-neutral-950 shadow-md ring-1 ring-black/10 hover:bg-neutral-100 disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{form.eventId ? 'Confirm & Update' : 'Confirm & Create Event'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* =====================================================
   2. Calendar Delete Confirmation Modal
   ===================================================== */
export const CalendarDeleteModal: React.FC<{
  event: GoogleCalendarEvent | null;
  isDeleting: boolean;
  onClose: () => void;
  onConfirmDelete: (event: GoogleCalendarEvent) => void;
}> = ({ event, isDeleting, onClose, onConfirmDelete }) => {
  if (!event) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#f3b8d0]" />
          <div>
            <h3 className="font-pixel text-lg text-neutral-950 dark:text-white">
              Delete Calendar Event?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Are you sure you want to remove{' '}
              <strong className="text-neutral-950 dark:text-white">
                “{event.summary}”
              </strong>{' '}
              from your Google Calendar? This action cannot be undone.
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-black/15 px-4 py-2 text-xs font-medium text-neutral-700 dark:border-white/16 dark:text-neutral-300"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => onConfirmDelete(event)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#f3b8d0]/60 bg-[#f3b8d0] px-4 py-2 text-xs font-semibold text-neutral-950 hover:brightness-105 disabled:opacity-60"
          >
            {isDeleting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            <span>Confirm Delete</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* =====================================================
   3. Secure In-App Gmail Reading Modal
   ===================================================== */
export const GmailReaderModal: React.FC<{
  message: GmailMessageDetail | null;
  isLoading: boolean;
  onClose: () => void;
}> = ({ message, isLoading, onClose }) => {
  if (!message && !isLoading) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-black/10 pb-3 dark:border-white/15">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-neutral-950 dark:text-white">
              {isLoading ? 'Loading message...' : message?.subject}
            </h3>
            {message && (
              <div className="mt-1 space-y-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                <div className="truncate">From: {message.from}</div>
                {message.to && <div className="truncate">To: {message.to}</div>}
                <div>Date: {message.date}</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-500 hover:bg-black/10 dark:text-neutral-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto rounded-xl border border-black/10 bg-white/60 p-4 text-sm leading-relaxed text-neutral-900 dark:border-white/12 dark:bg-black/45 dark:text-neutral-100">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[#c8b6ff]" />
            </div>
          ) : (
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
              {message?.bodyText || message?.snippet || 'No readable body text.'}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};

/* =====================================================
   4. Compose with ULTRON + Final Send Confirmation Modal
   ===================================================== */
export const GmailComposeModal: React.FC<{
  isOpen: boolean;
  initialPrompt?: string;
  initialTo?: string;
  initialSubject?: string;
  isDrafting: boolean;
  isSending: boolean;
  onClose: () => void;
  onDraftWithUltron: (
    prompt: string,
    to: string,
  ) => Promise<{ to: string; subject: string; body: string } | null>;
  onSendConfirmed: (payload: { to: string; subject: string; body: string }) => Promise<void>;
}> = ({
  isOpen,
  initialPrompt = '',
  initialTo = '',
  initialSubject = '',
  isDrafting,
  isSending,
  onClose,
  onDraftWithUltron,
  onSendConfirmed,
}) => {
  const [aiPrompt, setAiPrompt] = useState(initialPrompt);
  const [to, setTo] = useState(initialTo);
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setAiPrompt(initialPrompt);
    setTo(initialTo);
    setSubject(initialSubject);
    setBody('');
    setConfirmStep(false);
  }, [initialPrompt, initialSubject, initialTo, isOpen]);

  if (!isOpen) return null;

  const handleGenerateDraft = async () => {
    if (!aiPrompt.trim()) return;
    const drafted = await onDraftWithUltron(aiPrompt, to);
    if (drafted) {
      if (drafted.to) setTo(drafted.to);
      setSubject(drafted.subject);
      setBody(drafted.body);
      setConfirmStep(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/10 pb-3 dark:border-white/15">
          <h3 className="font-pixel flex items-center gap-2 text-lg text-neutral-950 dark:text-white">
            <Mail className="h-4 w-4 text-[#f3b8d0]" />
            Compose with ULTRON
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-500 hover:bg-black/10 dark:text-neutral-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* AI Draft Prompt Row */}
          <div className="rounded-xl border border-black/10 bg-white/50 p-3 dark:border-white/12 dark:bg-white/[0.04]">
            <label className="mb-1.5 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              Ask ULTRON to draft (never sends automatically)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g., Ask my professor for feedback on Friday's project"
                className="w-full rounded-xl border border-black/15 bg-white/90 px-3 py-1.5 text-xs text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
              />
              <button
                type="button"
                disabled={isDrafting || !aiPrompt.trim()}
                onClick={() => void handleGenerateDraft()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-950 shadow-sm hover:bg-neutral-100 disabled:opacity-50"
              >
                {isDrafting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[#5b21b6]" />
                )}
                <span>Draft</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              To *
            </label>
            <input
              type="email"
              required
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setConfirmStep(false);
              }}
              placeholder="recipient@example.com"
              className="w-full rounded-xl border border-black/15 bg-white/85 px-3.5 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Subject *
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setConfirmStep(false);
              }}
              className="w-full rounded-xl border border-black/15 bg-white/85 px-3.5 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Message Body *
            </label>
            <textarea
              rows={6}
              required
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setConfirmStep(false);
              }}
              className="w-full rounded-xl border border-black/15 bg-white/85 px-3.5 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
            />
          </div>

          {confirmStep && (
            <div className="rounded-xl border border-[#f3b8d0]/60 bg-[#f3b8d0]/15 p-3.5 text-xs text-neutral-900 dark:text-[#fce7f3]">
              <strong>Final Confirmation Required:</strong> Ready to send this email to{' '}
              <span className="font-mono">{to}</span> with subject “{subject}”?
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-black/10 pt-4 dark:border-white/15">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-black/15 px-4 py-2 text-xs font-medium text-neutral-700 dark:border-white/16 dark:text-neutral-300"
            >
              Cancel
            </button>

            {!confirmStep ? (
              <button
                type="button"
                disabled={!to.trim() || !subject.trim() || !body.trim()}
                onClick={() => setConfirmStep(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-semibold text-neutral-950 shadow-md ring-1 ring-black/10 hover:bg-neutral-100 disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Review & Send</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isSending}
                onClick={() => void onSendConfirmed({ to, subject, body })}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#f3b8d0] px-5 py-2 text-xs font-semibold text-neutral-950 shadow-md hover:brightness-105 disabled:opacity-50"
              >
                {isSending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Send Email</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* =====================================================
   5. Responsive In-App YouTube Player Modal
   ===================================================== */
export const YouTubePlayerModal: React.FC<{
  video: YouTubeVideoItem | null;
  onClose: () => void;
}> = ({ video, onClose }) => {
  if (!video) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div className="glass-panel w-full max-w-3xl overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/10 px-5 py-3.5 dark:border-white/15">
          <div className="min-w-0 pr-4">
            <h3 className="truncate text-sm font-semibold text-neutral-950 dark:text-white">
              {video.title}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {video.channelTitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={video.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-950 shadow-sm ring-1 ring-black/10 hover:bg-neutral-100"
            >
              <span>Open in YouTube</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-neutral-500 hover:bg-black/10 dark:text-neutral-400 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="aspect-video w-full bg-black">
          <iframe
            src={video.embedUrl}
            title={video.title}
            className="h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>

        {video.description && (
          <div className="max-h-28 overflow-y-auto px-5 py-3 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
            {video.description}
          </div>
        )}
      </div>
    </div>
  );
};
