// src/components/feedback/FeedbackButton.jsx - a "Feedback" button on every page, and the form it opens
import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { AlertCircle, Check, Loader, MessageSquare, Send, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { feedbackApi } from '../../utils/api';

const KINDS = [
    ['problem', 'Problem'],
    ['idea', 'Idea'],
    ['question', 'Question'],
    ['other', 'Other'],
];
const MAX = 2000;

const FeedbackDialog = ({ onClose }) => {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const [kind, setKind] = useState('problem');
    const [message, setMessage] = useState('');
    const [contact, setContact] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [sent, setSent] = useState(false);
    const textRef = useRef(null);

    useEffect(() => {
        const previous = document.activeElement;
        requestAnimationFrame(() => textRef.current?.focus());
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            if (previous instanceof HTMLElement) previous.focus?.();
        };
    }, [onClose]);

    const submit = async (e) => {
        e.preventDefault();
        if (message.trim().length < 3) {
            setError('Please write a few words.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            await feedbackApi.send({ kind, message: message.trim(), contact: user ? '' : contact.trim(), page: pathname });
            setSent(true);
        } catch (err) {
            setError(err.message || 'Could not send. Please try again.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-end justify-center px-4 pb-4 sm:items-center" role="presentation">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] dark:bg-black/60" onClick={onClose} aria-hidden="true" />
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="feedback-title"
                className="animate-in relative w-full max-w-md overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
            >
                <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                    <h2 id="feedback-title" className="text-[15px] font-semibold tracking-[-0.01em]">Send feedback</h2>
                    <button type="button" onClick={onClose} className="btn btn-ghost btn-icon btn-sm" aria-label="Close">
                        <X />
                    </button>
                </div>

                {sent ? (
                    <div className="px-5 py-8 text-center">
                        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-bg-subtle">
                            <Check className="h-5 w-5 text-success" aria-hidden="true" />
                        </div>
                        <p className="font-medium text-fg">Thank you!</p>
                        <p className="copy mt-1">Your message reached us. We read every one.</p>
                        <button type="button" onClick={onClose} className="btn btn-secondary mt-6">Close</button>
                    </div>
                ) : (
                    <form onSubmit={submit} className="space-y-4 px-5 py-4">
                        <div>
                            <p className="field-label">What is it about?</p>
                            <div className="segmented" role="group" aria-label="Type of feedback">
                                {KINDS.map(([id, label]) => (
                                    <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label htmlFor="feedback-message" className="field-label">Your message</label>
                            <textarea
                                id="feedback-message"
                                ref={textRef}
                                rows={5}
                                maxLength={MAX}
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                placeholder={kind === 'problem'
                                    ? 'What went wrong? What did you expect to happen?'
                                    : kind === 'idea' ? 'What would make FCRDEMCO more useful for you?' : 'Tell us more…'}
                                className="input h-auto resize-y py-2"
                            />
                            <p className="tabular mt-1 text-right text-[12px] text-fg-subtle">{message.length}/{MAX}</p>
                        </div>

                        {user ? (
                            <p className="text-[12px] text-fg-subtle">Sent as {user.name} ({user.email}), so we can reply.</p>
                        ) : (
                            <div>
                                <label htmlFor="feedback-contact" className="field-label">Email or phone <span className="font-normal text-fg-subtle">(optional)</span></label>
                                <input
                                    id="feedback-contact"
                                    value={contact}
                                    maxLength={120}
                                    onChange={(e) => setContact(e.target.value)}
                                    placeholder="If you want a reply"
                                    className="input"
                                    autoComplete="email"
                                />
                            </div>
                        )}

                        {error && (
                            <div className="note note-error" role="alert">
                                <AlertCircle aria-hidden="true" />
                                <span className="text-[13px]">{error}</span>
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2">
                            <button type="button" onClick={onClose} className="btn btn-ghost btn-sm" disabled={busy}>Cancel</button>
                            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || message.trim().length < 3}>
                                {busy ? <Loader className="animate-spin" /> : <Send />} Send
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};

const FeedbackButton = () => {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="btn btn-secondary btn-sm fixed bottom-4 right-4 z-40 rounded-full shadow-md"
                aria-haspopup="dialog"
            >
                <MessageSquare /> Feedback
            </button>
            {open && <FeedbackDialog onClose={() => setOpen(false)} />}
        </>
    );
};

export default FeedbackButton;
