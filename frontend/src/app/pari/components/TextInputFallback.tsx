'use client';

import React, { useState, KeyboardEvent } from 'react';

interface TextInputFallbackProps {
  onSend: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * Text Input Fallback Component
 * Allows users to type questions when voice is not available
 */
export function TextInputFallback({
  onSend,
  disabled = false,
  placeholder = 'Type your question here...',
}: TextInputFallbackProps) {
  const [text, setText] = useState('');

  const handleSend = () => {
    if (text.trim() && !disabled) {
      onSend(text.trim());
      setText('');
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          className={`w-full px-4 py-2.5 pr-10 rounded-full border ${
            disabled
              ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
              : 'bg-white border-gray-300 text-gray-800 focus:border-purple-500 focus:ring-2 focus:ring-purple-200'
          } outline-none transition-all`}
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          <svg
            className={`w-5 h-5 ${disabled ? 'text-gray-300' : 'text-gray-400'}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
            />
          </svg>
        </div>
      </div>

      <button
        onClick={handleSend}
        disabled={disabled || !text.trim()}
        className={`px-4 py-2.5 rounded-full font-medium transition-all ${
          disabled || !text.trim()
            ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
            : 'bg-purple-500 text-white hover:bg-purple-600 active:bg-purple-700'
        }`}
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
          />
        </svg>
      </button>
    </div>
  );
}
