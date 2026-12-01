import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquare, Mic, Send, Trash2, Volume2, X } from 'lucide-react';
import { useHub } from '../context/HubContext';
import { getT } from '../data/translations';
import { api } from '../services/api';
import { CourseLevel, Language, TutorMessage } from '../types/hub';
import { playTextSpeech } from '../utils/audioPlayer';

interface HubTutorProps {
  courseId?: string;
  level?: CourseLevel;
  moduleIndex?: number;
  lessonIndex?: number;
  lessonTitle?: string;
}

export const HubTutor: React.FC<HubTutorProps> = ({
  courseId,
  level,
  moduleIndex,
  lessonIndex,
  lessonTitle,
}) => {
  const { lessonLang, state, addTutorMessage, clearTutorChat } = useHub();
  const t = getT('en');
  const [replyLang, setReplyLang] = useState<Language>(lessonLang);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listeningVoice, setListeningVoice] = useState(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setReplyLang(lessonLang);
  }, [lessonLang]);

  const chatKey = courseId || 'general';
  const messages = state.tutorChats[chatKey] || [];

  const speechRecSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim().slice(0, 500);
    if (!trimmed || sending) return;

    setError(null);
    const userMsg: TutorMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };
    addTutorMessage(chatKey, userMsg);
    setInput('');
    setSending(true);

    try {
      const res = await api.askTutor({
        courseId,
        level,
        moduleIndex,
        lessonIndex,
        lessonTitle,
        uiLang: replyLang,
        message: trimmed,
        history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      });
      addTutorMessage(chatKey, {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hub Tutor could not reply.');
    } finally {
      setSending(false);
    }
  };

  const handleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: { 0: { 0: { transcript: string } } } }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: { 0: { 0: { transcript: string } } } }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) return;

    const rec = new Rec();
    rec.lang = replyLang === 'ml' ? 'ml-IN' : 'en-US';
    rec.interimResults = false;
    setListeningVoice(true);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListeningVoice(false);
    rec.onend = () => setListeningVoice(false);
    rec.start();
  };

  const quickButtons = [
    t.tutor.quickActions.explainSimply,
    t.tutor.quickActions.giveExample,
    t.tutor.quickActions.translateMl,
    t.tutor.quickActions.summarize,
    t.tutor.quickActions.askQuestion,
  ];

  const welcomeText = lessonTitle
    ? t.tutor.welcomeLesson.replace('{lesson}', lessonTitle)
    : t.tutor.welcomeGeneral;

  return (
    <>
      {/* Floating Launcher (positioned safely above mobile bottom nav) */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t.tutor.name}
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 inline-flex items-center gap-2 min-h-[48px] px-4 py-3 rounded-full bg-blue-900 hover:bg-blue-800 text-white shadow-lg border border-blue-700 text-sm font-semibold transition-transform hover:scale-[1.02] cursor-pointer"
        >
          <MessageSquare className="w-5 h-5 text-orange-400" />
          <span>{t.tutor.name}</span>
        </button>
      )}

      {/* Non-blocking Chat Panel */}
      {open && (
        <div
          className="fixed bottom-20 right-3 left-3 sm:left-auto sm:w-96 md:bottom-6 md:right-6 z-50 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[72vh]"
          role="dialog"
          aria-label={t.tutor.name}
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-blue-900 text-white rounded-t-2xl">
            <div className="min-w-0">
              <div className="font-display font-bold text-sm truncate">{t.tutor.name}</div>
              <div className="text-[11px] text-blue-100 truncate">
                {lessonTitle || t.tutor.subtitle}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center bg-blue-950/60 rounded-lg p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setReplyLang('en')}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    replyLang === 'en' ? 'bg-white text-blue-900' : 'text-blue-100'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setReplyLang('ml')}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    replyLang === 'ml' ? 'bg-white text-blue-900' : 'text-blue-100'
                  }`}
                >
                  ML
                </button>
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearTutorChat(chatKey)}
                  title={t.tutor.clearChat}
                  aria-label={t.tutor.clearChat}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t.footer.close}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Privacy Reminder */}
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            {t.tutor.privacyNote}
          </div>

          {/* Message List */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-sm">
            <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-slate-800 dark:text-slate-200">
              {welcomeText}
            </div>

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 whitespace-pre-wrap leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-blue-900 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {m.text}
                </div>
                {m.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() =>
                      void playTextSpeech({
                        text: m.text,
                        langCode: replyLang === 'ml' ? 'ml-IN' : 'en-US',
                        langName: replyLang === 'ml' ? 'Malayalam' : 'English',
                      })
                    }
                    className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-blue-900 dark:hover:text-teal-300 cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                    {t.tutor.listenReply}
                  </button>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.common.loading}</span>
              </div>
            )}

            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <div ref={listEndRef} />
          </div>

          {/* Quick Action Buttons */}
          <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-800 flex gap-1.5 overflow-x-auto">
            {quickButtons.map((qb) => (
              <button
                key={qb}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(qb)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {qb}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            {speechRecSupported && (
              <button
                type="button"
                onClick={handleVoiceInput}
                title={t.tutor.speakInput}
                aria-label={t.tutor.speakInput}
                className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center border cursor-pointer ${
                  listeningVoice
                    ? 'bg-red-600 border-red-600 text-white'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
            <input
              type="text"
              maxLength={500}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.tutor.placeholder}
              className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label={t.tutor.send}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
