'use client';

/**
 * AI Career Assistant — Phase 2 feature 4.
 *
 * One chat turn per request (the backend keeps a 12-message window per user
 * and prunes at 100), quick actions send a preset prompt with the matching
 * action tag, and history loads oldest-first on mount.
 */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { apiDelete, apiPost, apiGet } from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import { Button, Spinner, EmptyState } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import {
  AiOffNotice,
  aiErrorMessage,
  isAiUnavailable,
} from '@/features/ai/components/AiOffNotice';
import type { CareerChatReply, CareerChatTurn, CareerQuickAction } from '@/types';

const QUICK_ACTIONS: Array<{ action: CareerQuickAction; label: string; prompt: string }> = [
  {
    action: 'CAREER_STRATEGY',
    label: 'Career strategy',
    prompt: 'Build me a career strategy plan for the next 12 months.',
  },
  {
    action: 'RESUME_REVIEW',
    label: 'Resume review',
    prompt: 'Review my resume and tell me what to improve.',
  },
  {
    action: 'INTERVIEW_PREP',
    label: 'Interview prep',
    prompt: 'Help me prepare for interviews for my target roles.',
  },
  {
    action: 'SKILL_ANALYSIS',
    label: 'Skill analysis',
    prompt: 'Analyse my skills and tell me what I should learn next.',
  },
  {
    action: 'DISCOVER_JOBS',
    label: 'Discover jobs',
    prompt: 'Suggest roles and a search strategy that fit my profile.',
  },
];

interface DisplayTurn {
  role: 'user' | 'assistant';
  content: string;
  pending?: boolean;
}

export default function CareerAssistantPage() {
  const [turns, setTurns] = useState<DisplayTurn[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [aiOff, setAiOff] = useState(false);
  const [notice, setNotice] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  // Load persisted history once on mount.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await apiGet<{ history: CareerChatTurn[] }>(endpoints.ai.chatHistory);
        if (cancelled) return;
        setTurns(
          data.history.map((row) => ({
            role: row.role === 'user' ? 'user' : 'assistant',
            content: row.content,
          })),
        );
      } catch {
        // An empty chat is a fine default; the input still works.
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the newest message in view.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns]);

  const send = async (message: string, quickAction: CareerQuickAction | null = null) => {
    const trimmed = message.trim();
    if (!trimmed || sending) return;

    setError('');
    setAiOff(false);
    setNotice('');
    setInput('');
    setSending(true);
    setTurns((current) => [
      ...current,
      { role: 'user', content: trimmed },
      { role: 'assistant', content: 'Thinking…', pending: true },
    ]);

    try {
      const reply = await apiPost<CareerChatReply>(endpoints.ai.chat, {
        message: trimmed,
        quick_action: quickAction,
      });
      setTurns((current) => {
        const next = [...current];
        next[next.length - 1] = { role: 'assistant', content: reply.reply };
        return next;
      });
    } catch (err) {
      // Drop the pending bubble and surface the failure.
      setTurns((current) => current.slice(0, -1));
      setAiOff(isAiUnavailable(err));
      setError(aiErrorMessage(err, 'The assistant could not reply.'));
      setInput(trimmed);
    } finally {
      setSending(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send(input);
    }
  };

  const clearHistory = async () => {
    setNotice('');
    try {
      await apiDelete(endpoints.ai.chatHistory);
      setTurns([]);
      setNotice('Conversation cleared.');
    } catch (err) {
      setError(aiErrorMessage(err, 'Could not clear the conversation.'));
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Career Assistant</h1>
          <p className="mt-1 text-sm text-slate-500">
            Ask about career strategy, resumes, interviews or what to learn next.
          </p>
        </div>
        {turns.length > 0 && (
          <Button variant="secondary" size="sm" onClick={() => void clearHistory()}>
            Clear conversation
          </Button>
        )}
      </header>

      {aiOff && <AiOffNotice />}
      {error && !aiOff && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      <section className="card flex flex-col overflow-hidden p-0">
        {/* Messages */}
        <div
          ref={scrollRef}
          className="min-h-[320px] max-h-[55vh] flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6"
        >
          {historyLoading ? (
            <div className="flex h-full items-center justify-center gap-3 text-sm text-slate-500">
              <Spinner /> Loading conversation…
            </div>
          ) : turns.length === 0 ? (
            <EmptyState
              icon={<NavIcon name="chat" className="h-10 w-10" />}
              title="Start a conversation"
              description="Pick a quick action below or type your own question. The assistant sees your profile context for better answers."
            />
          ) : (
            turns.map((turn, index) => (
              <div
                key={index}
                className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    turn.role === 'user'
                      ? 'bg-brand-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  } ${turn.pending ? 'italic text-slate-400' : ''}`}
                >
                  {turn.content.split('\n').map((line, lineIndex) => (
                    <p key={lineIndex} className={lineIndex > 0 ? 'mt-1.5' : ''}>
                      {line || ' '}
                    </p>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-slate-100 px-4 py-4 sm:px-6">
          <div className="mb-3 flex flex-wrap gap-2">
            {QUICK_ACTIONS.map((quick) => (
              <button
                key={quick.action}
                type="button"
                disabled={sending}
                onClick={() => void send(quick.prompt, quick.action)}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {quick.label}
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask the assistant anything about your career…"
              aria-label="Message the career assistant"
              className="input min-h-[52px] resize-none"
            />
            <Button type="submit" loading={sending} disabled={input.trim().length === 0}>
              Send
            </Button>
          </form>
          <p className="mt-2 text-xs text-slate-400">
            Enter sends the message, Shift + Enter adds a line.
          </p>
        </div>
      </section>
    </div>
  );
}
