'use client';

import React, { useEffect, useRef } from 'react';

export interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  isPartial?: boolean;
}

interface TranscriptDisplayProps {
  entries: TranscriptEntry[];
  maxHeight?: string;
}

/**
 * Transcript Display Component
 * Shows the conversation history with auto-scroll
 */
export function TranscriptDisplay({
  entries,
  maxHeight = '200px',
}: TranscriptDisplayProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new entries are added
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries]);

  if (entries.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-gray-400 text-sm py-4"
        style={{ minHeight: '100px' }}
      >
        <p>Conversation will appear here...</p>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      className="overflow-y-auto space-y-3 pr-2"
      style={{ maxHeight }}
    >
      {entries.map((entry) => (
        <div
          key={entry.id}
          className={`flex ${entry.role === 'user' ? 'justify-end' : 'justify-start'}`}
        >
          <div
            className={`max-w-[85%] rounded-2xl px-4 py-2 ${
              entry.role === 'user'
                ? 'bg-purple-500 text-white rounded-br-md'
                : 'bg-gray-100 text-gray-800 rounded-bl-md'
            } ${entry.isPartial ? 'opacity-70' : ''}`}
          >
            {/* Role indicator */}
            <div
              className={`text-xs mb-1 ${
                entry.role === 'user' ? 'text-purple-200' : 'text-gray-500'
              }`}
            >
              {entry.role === 'user' ? 'You' : 'Pari'}
            </div>

            {/* Text content */}
            <p className="text-sm whitespace-pre-wrap">{entry.text}</p>

            {/* Timestamp */}
            <div
              className={`text-xs mt-1 ${
                entry.role === 'user' ? 'text-purple-200' : 'text-gray-400'
              }`}
            >
              {entry.timestamp.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
              {entry.isPartial && ' (typing...)'}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
