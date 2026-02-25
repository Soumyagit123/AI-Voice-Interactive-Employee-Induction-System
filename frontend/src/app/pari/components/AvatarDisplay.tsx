'use client';

import React, { useEffect, useState } from 'react';

export type AvatarState = 'idle' | 'listening' | 'speaking' | 'thinking';

interface AvatarDisplayProps {
  state: AvatarState;
  amplitude: number; // 0-1 for lip sync
  name?: string;
  size?: 'small' | 'medium' | 'large';
}

/**
 * Avatar Display Component for Pari
 * Shows an animated avatar with lip sync based on audio amplitude
 */
export function AvatarDisplay({
  state,
  amplitude,
  name = 'Pari',
  size = 'medium',
}: AvatarDisplayProps) {
  const [blinkState, setBlinkState] = useState(false);

  // Random blinking animation
  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setBlinkState(true);
      setTimeout(() => setBlinkState(false), 150);
    }, 3000 + Math.random() * 2000);

    return () => clearInterval(blinkInterval);
  }, []);

  // Calculate mouth openness based on amplitude
  const mouthOpenness = state === 'speaking' ? Math.min(amplitude * 1.5, 1) : 0;

  // State-based styling
  const getStateStyles = () => {
    switch (state) {
      case 'listening':
        return 'ring-4 ring-blue-400 ring-opacity-50';
      case 'speaking':
        return 'ring-4 ring-green-400 ring-opacity-50';
      case 'thinking':
        return 'ring-4 ring-yellow-400 ring-opacity-50 animate-pulse';
      default:
        return 'ring-2 ring-gray-200';
    }
  };

  // State label
  const getStateLabel = () => {
    switch (state) {
      case 'listening':
        return 'Listening...';
      case 'speaking':
        return 'Speaking';
      case 'thinking':
        return 'Thinking...';
      default:
        return 'Ready';
    }
  };

  // Size classes
  const getSizeClasses = () => {
    switch (size) {
      case 'small':
        return 'w-16 h-16';
      case 'large':
        return 'w-40 h-40';
      default:
        return 'w-32 h-32';
    }
  };

  return (
    <div className="flex flex-col items-center">
      {/* Avatar Container */}
      <div
        className={`relative ${getSizeClasses()} rounded-full bg-gradient-to-br from-purple-500 to-pink-500 ${getStateStyles()} transition-all duration-300 overflow-hidden`}
      >
        {/* Face */}
        <div className="absolute inset-0 flex items-center justify-center">
          <svg viewBox="0 0 100 100" className="w-full h-full">
            {/* Background circle */}
            <circle cx="50" cy="50" r="48" fill="url(#avatarGradient)" />

            {/* Gradient definition */}
            <defs>
              <linearGradient
                id="avatarGradient"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#8B5CF6" />
                <stop offset="100%" stopColor="#EC4899" />
              </linearGradient>
            </defs>

            {/* Hair */}
            <ellipse cx="50" cy="25" rx="35" ry="20" fill="#4A3728" />
            <ellipse cx="25" cy="35" rx="12" ry="20" fill="#4A3728" />
            <ellipse cx="75" cy="35" rx="12" ry="20" fill="#4A3728" />

            {/* Face */}
            <ellipse cx="50" cy="55" rx="30" ry="32" fill="#FDBCB4" />

            {/* Eyes */}
            <g>
              {/* Left eye */}
              <ellipse
                cx="38"
                cy="50"
                rx="6"
                ry={blinkState ? 1 : 4}
                fill="white"
              />
              <circle cx="38" cy="50" r={blinkState ? 0 : 2.5} fill="#4A3728" />

              {/* Right eye */}
              <ellipse
                cx="62"
                cy="50"
                rx="6"
                ry={blinkState ? 1 : 4}
                fill="white"
              />
              <circle cx="62" cy="50" r={blinkState ? 0 : 2.5} fill="#4A3728" />
            </g>

            {/* Eyebrows */}
            <path
              d="M32 43 Q38 40 44 43"
              stroke="#4A3728"
              strokeWidth="1.5"
              fill="none"
            />
            <path
              d="M56 43 Q62 40 68 43"
              stroke="#4A3728"
              strokeWidth="1.5"
              fill="none"
            />

            {/* Nose */}
            <ellipse cx="50" cy="58" rx="2" ry="3" fill="#E8A090" />

            {/* Mouth - animated based on amplitude */}
            <ellipse
              cx="50"
              cy="68"
              rx={6 + mouthOpenness * 4}
              ry={2 + mouthOpenness * 6}
              fill={state === 'speaking' ? '#FF6B6B' : '#FF8A8A'}
              className="transition-all duration-75"
            />

            {/* Cheeks */}
            <circle cx="30" cy="60" r="4" fill="#FFB6C1" opacity="0.6" />
            <circle cx="70" cy="60" r="4" fill="#FFB6C1" opacity="0.6" />
          </svg>
        </div>

        {/* Listening animation waves */}
        {state === 'listening' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="absolute w-40 h-40 rounded-full border-2 border-blue-400 opacity-30 animate-ping" />
            <div
              className="absolute w-44 h-44 rounded-full border-2 border-blue-400 opacity-20 animate-ping"
              style={{ animationDelay: '0.5s' }}
            />
          </div>
        )}

        {/* Speaking animation waves */}
        {state === 'speaking' && (
          <div className="absolute bottom-0 left-0 right-0 h-8 flex items-end justify-center gap-1 pb-1">
            {[...Array(5)].map((_, i) => (
              <div
                key={i}
                className="w-1 bg-white rounded-full opacity-60 transition-all duration-75"
                style={{
                  height: `${Math.max(4, amplitude * 24 * (0.5 + Math.random() * 0.5))}px`,
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Name and Status - hidden for small size */}
      {size !== 'small' && (
        <div className="mt-3 text-center">
          <h3 className="text-lg font-semibold text-gray-800">{name}</h3>
          <p
            className={`text-sm ${
              state === 'listening'
                ? 'text-blue-600'
                : state === 'speaking'
                  ? 'text-green-600'
                  : state === 'thinking'
                    ? 'text-yellow-600'
                    : 'text-gray-500'
            }`}
          >
            {getStateLabel()}
          </p>
        </div>
      )}
    </div>
  );
}
