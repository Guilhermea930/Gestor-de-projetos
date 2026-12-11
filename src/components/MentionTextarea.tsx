import { useEffect, useMemo, useRef, useState } from 'react';
import { AtSign } from 'lucide-react';
import type { User } from '../types/pm';
import {
  detectActiveMentionQuery,
  filterMentionCandidates,
  getMentionableUsers,
  getUserMentionHandle,
  insertMentionAtCursor,
  tokenizeTextWithMentions,
} from '../domain/mentions';
import { ROLE_METADATA } from '../domain/permissions';

interface MentionTextareaProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  users: User[];
  className?: string;
  testId?: string;
  ariaLabel?: string;
  helperHint?: string;
}

export function MentionTextarea({
  id,
  value,
  onChange,
  onBlur,
  placeholder,
  rows = 3,
  disabled = false,
  autoFocus = false,
  users,
  className = '',
  testId,
  ariaLabel,
  helperHint,
}: MentionTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cursorPos, setCursorPos] = useState<number>(value.length);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const mentionableUsers = useMemo(() => getMentionableUsers(users), [users]);

  const activeQuery = useMemo(() => {
    if (disabled || !isOpen) return null;
    return detectActiveMentionQuery(value, cursorPos);
  }, [disabled, isOpen, value, cursorPos]);

  const candidates = useMemo(() => {
    if (!activeQuery) return [];
    return filterMentionCandidates(mentionableUsers, activeQuery.query).slice(0, 8);
  }, [activeQuery, mentionableUsers]);

  const showDropdown = Boolean(activeQuery && candidates.length > 0 && !disabled);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [activeQuery?.query, candidates.length]);

  useEffect(() => {
    if (!showDropdown) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, [showDropdown]);

  const applyCandidate = (targetUser: User) => {
    const pos = textareaRef.current?.selectionStart ?? cursorPos;
    const { nextText, nextCursorPos } = insertMentionAtCursor(
      value,
      pos,
      targetUser,
      mentionableUsers
    );
    onChange(nextText);
    setCursorPos(nextCursorPos);
    setIsOpen(false);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursorPos, nextCursorPos);
      }
    });
  };

  return (
    <div ref={containerRef} className="relative">
      <textarea
        ref={textareaRef}
        id={id}
        data-testid={testId}
        aria-label={ariaLabel}
        rows={rows}
        autoFocus={autoFocus}
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          const nextVal = e.target.value;
          const nextPos = e.target.selectionStart ?? nextVal.length;
          onChange(nextVal);
          setCursorPos(nextPos);
          setIsOpen(Boolean(detectActiveMentionQuery(nextVal, nextPos)));
        }}
        onClick={(e) => {
          const pos = e.currentTarget.selectionStart ?? value.length;
          setCursorPos(pos);
          setIsOpen(Boolean(detectActiveMentionQuery(value, pos)));
        }}
        onKeyUp={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === 'Escape') {
            return;
          }
          const pos = e.currentTarget.selectionStart ?? value.length;
          setCursorPos(pos);
          setIsOpen(Boolean(detectActiveMentionQuery(value, pos)));
        }}
        onKeyDown={(e) => {
          if (!showDropdown) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightedIdx((prev) => (prev + 1) % candidates.length);
            return;
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightedIdx((prev) => (prev - 1 + candidates.length) % candidates.length);
            return;
          }
          if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            const chosen = candidates[highlightedIdx] ?? candidates[0];
            if (chosen) applyCandidate(chosen);
            return;
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            setIsOpen(false);
          }
        }}
        onBlur={() => {
          // Small delay allows mousedown on dropdown item to run before blur closes
          setTimeout(() => {
            if (!containerRef.current?.contains(document.activeElement)) {
              setIsOpen(false);
              onBlur?.();
            }
          }, 120);
        }}
        className={className}
      />

      {helperHint && !disabled && (
        <div className="mt-1 flex items-center gap-1 text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
          <AtSign className="w-3 h-3 shrink-0" />
          <span>{helperHint}</span>
        </div>
      )}

      {showDropdown && (
        <div
          role="listbox"
          aria-label="Mencionar usuário"
          data-testid="mention-autocomplete-menu"
          className="absolute left-0 right-0 top-full mt-1 z-50 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] shadow-lg overflow-hidden max-h-[220px] overflow-y-auto"
        >
          <div className="px-2.5 py-1.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
            <span className="font-medium uppercase tracking-wide">Mencionar colaborador</span>
            <span className="font-mono">Enter para selecionar</span>
          </div>
          <ul className="divide-y divide-[#F3F4F6] dark:divide-[#212836]">
            {candidates.map((u, idx) => {
              const handle = getUserMentionHandle(u, mentionableUsers);
              const isHighlighted = idx === highlightedIdx;
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    data-testid={`mention-option-${u.id}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyCandidate(u);
                    }}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    className={`w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      isHighlighted
                        ? 'bg-[#EFF6FF] dark:bg-[#172554]/60'
                        : 'hover:bg-[#F9FAFB] dark:hover:bg-[#1C212B]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-[2px] bg-[#18191C] dark:bg-[#303847] text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                        {u.initials}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] truncate">
                          {u.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#2563EB] dark:text-[#60A5FA] truncate">
                          @{handle}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                      {ROLE_METADATA[u.role].label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

interface MentionHighlightedTextProps {
  text: string;
  users: User[];
  className?: string;
}

export function MentionHighlightedText({
  text,
  users,
  className = '',
}: MentionHighlightedTextProps) {
  const segments = useMemo(() => tokenizeTextWithMentions(text, users), [text, users]);
  if (segments.length === 0) return null;

  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.isMention ? (
          <span
            key={idx}
            title={seg.user ? `${seg.user.name} (${ROLE_METADATA[seg.user.role].label})` : undefined}
            className="inline-block px-1 py-0.2 rounded-[2px] font-medium text-[#1D4ED8] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#172554]/65"
          >
            {seg.text}
          </span>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </span>
  );
}
