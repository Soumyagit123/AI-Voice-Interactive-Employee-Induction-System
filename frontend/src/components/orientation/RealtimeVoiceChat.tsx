'use client';

import { useEffect, useRef } from 'react';
import { useRealtimeVoice, ConversationMessage } from '../../hooks/useRealtimeVoice';

interface RealtimeVoiceChatProps {
  sessionId: string;
  employeeId?: string;
  isEnabled: boolean;
  onConversationUpdate?: (conversation: { user: string; assistant: string; history: ConversationMessage[] }) => void;
}

/**
 * Realtime Voice Chat Component
 * Uses OpenAI Realtime API for natural, low-latency voice conversations
 */
export default function RealtimeVoiceChat({
  sessionId,
  employeeId = 'guest',
  isEnabled,
  onConversationUpdate,
}: RealtimeVoiceChatProps) {
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'ws://localhost:3000';
  const conversationEndRef = useRef<HTMLDivElement>(null);

  const {
    status,
    isConnected,
    isSessionActive,
    isSpeaking,
    userTranscript,
    assistantTranscript,
    conversationHistory,
    error,
    connect,
    disconnect,
    startSession,
    endSession,
  } = useRealtimeVoice({
    backendUrl,
    sessionId,
    employeeId,
    autoStart: false,
  });

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (conversationEndRef.current) {
      conversationEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [conversationHistory]);

  // Connect when enabled
  useEffect(() => {
    if (isEnabled && !isConnected) {
      console.log('🎙️  Connecting to voice service...');
      connect();
    } else if (!isEnabled && isConnected) {
      console.log('🔴 Disconnecting from voice service...');
      disconnect();
    }
  }, [isEnabled, isConnected, connect, disconnect]);

  // Start session once connected
  useEffect(() => {
    if (isConnected && !isSessionActive && isEnabled) {
      console.log('▶️  Starting voice session...');
      startSession();
    }
  }, [isConnected, isSessionActive, isEnabled, startSession]);

  // Notify parent of conversation updates
  useEffect(() => {
    if (onConversationUpdate && (userTranscript || assistantTranscript || conversationHistory.length > 0)) {
      onConversationUpdate({
        user: userTranscript,
        assistant: assistantTranscript,
        history: conversationHistory,
      });
    }
  }, [userTranscript, assistantTranscript, conversationHistory, onConversationUpdate]);

  // Handle session end
  const handleEndSession = () => {
    endSession();
  };

  // Get status color
  const getStatusColor = () => {
    switch (status) {
      case 'connecting':
        return 'bg-yellow-500 animate-pulse';
      case 'ready':
      case 'listening':
        return 'bg-blue-500';
      case 'speaking':
        return 'bg-green-500 animate-pulse';
      case 'processing':
        return 'bg-purple-500 animate-pulse';
      case 'error':
        return 'bg-red-500';
      default:
        return 'bg-gray-400';
    }
  };

  // Get status text
  const getStatusText = () => {
    switch (status) {
      case 'connecting':
        return 'Connecting to voice service...';
      case 'ready':
        return 'Voice ready - starting session...';
      case 'listening':
        return isSpeaking ? 'Listening to you...' : 'Waiting for you to speak...';
      case 'speaking':
        return 'Assistant is speaking...';
      case 'processing':
        return 'Processing your question...';
      case 'error':
        return error || 'An error occurred';
      default:
        return 'Voice chat disabled';
    }
  };

  // Get status icon
  const getStatusIcon = () => {
    switch (status) {
      case 'listening':
        return (
          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
          </svg>
        );
      case 'speaking':
        return (
          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217zM14.657 2.929a1 1 0 011.414 0A9.972 9.972 0 0119 10a9.972 9.972 0 01-2.929 7.071 1 1 0 01-1.414-1.414A7.971 7.971 0 0017 10c0-2.21-.894-4.208-2.343-5.657a1 1 0 010-1.414zm-2.829 2.828a1 1 0 011.415 0A5.983 5.983 0 0115 10a5.984 5.984 0 01-1.757 4.243 1 1 0 01-1.415-1.415A3.984 3.984 0 0013 10a3.983 3.983 0 00-1.172-2.828 1 1 0 010-1.415z" clipRule="evenodd" />
          </svg>
        );
      case 'processing':
        return (
          <svg className="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        );
      case 'error':
        return (
          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
        );
      default:
        return (
          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
          </svg>
        );
    }
  };

  if (!isEnabled) {
    return null;
  }

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {/* Main voice chat card */}
      <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-96">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${getStatusColor()}`} />
            <h3 className="text-lg font-semibold text-gray-900">Voice Assistant</h3>
          </div>
          {isSessionActive && (
            <button
              onClick={handleEndSession}
              className="text-gray-400 hover:text-red-500 transition"
              title="End voice session"
            >
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          )}
        </div>

        {/* Status section */}
        <div className="bg-gray-50 rounded-lg p-4 mb-4">
          <div className="flex items-center gap-3">
            <div className={`${status === 'listening' && isSpeaking ? 'text-blue-600' : status === 'speaking' ? 'text-green-600' : status === 'error' ? 'text-red-600' : 'text-gray-600'}`}>
              {getStatusIcon()}
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-gray-900">
                {getStatusText()}
              </p>
            </div>
          </div>
        </div>

        {/* Conversation display - Full history */}
        {(conversationHistory.length > 0 || userTranscript || assistantTranscript) && (
          <div className="space-y-2 mb-4 max-h-72 overflow-y-auto pr-1">
            {/* Show conversation history */}
            {conversationHistory.map((msg, idx) => (
              <div
                key={idx}
                className={`rounded-lg p-3 ${
                  msg.role === 'user'
                    ? 'bg-blue-50 ml-4'
                    : 'bg-green-50 mr-4'
                }`}
              >
                <p className={`text-xs font-semibold mb-1 ${
                  msg.role === 'user' ? 'text-blue-900' : 'text-green-900'
                }`}>
                  {msg.role === 'user' ? 'You:' : 'Assistant:'}
                </p>
                <p className={`text-sm ${
                  msg.role === 'user' ? 'text-blue-800' : 'text-green-800'
                }`}>
                  {msg.content}
                </p>
              </div>
            ))}

            {/* Show current in-progress transcripts */}
            {userTranscript && !conversationHistory.some(m => m.content === userTranscript) && (
              <div className="bg-blue-50 rounded-lg p-3 ml-4 animate-pulse">
                <p className="text-xs font-semibold text-blue-900 mb-1">You:</p>
                <p className="text-sm text-blue-800">{userTranscript}</p>
              </div>
            )}

            {assistantTranscript && !conversationHistory.some(m => m.content === assistantTranscript) && (
              <div className="bg-green-50 rounded-lg p-3 mr-4 animate-pulse">
                <p className="text-xs font-semibold text-green-900 mb-1">Assistant:</p>
                <p className="text-sm text-green-800">{assistantTranscript}</p>
              </div>
            )}

            <div ref={conversationEndRef} />
          </div>
        )}

        {/* Instructions - Only show when no conversation yet */}
        {status === 'listening' && conversationHistory.length === 0 && !userTranscript && !assistantTranscript && (
          <div className="bg-blue-50 rounded-lg p-4">
            <div className="flex items-start gap-2">
              <svg className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
              <div className="flex-1">
                <p className="text-xs font-semibold text-blue-900 mb-1">Voice Assistant Ready!</p>
                <ul className="text-xs text-blue-800 space-y-1">
                  <li>• Just start speaking naturally - say "Hello" or ask a question</li>
                  <li>• No wake word needed - always listening</li>
                  <li>• You can interrupt the assistant anytime</li>
                  <li>• Ask about leave policies, benefits, or any HR topic</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Error display */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <p className="text-sm font-medium text-red-900">Error:</p>
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {/* Visual waveform indicator */}
        {(status === 'listening' || status === 'speaking') && (
          <div className="mt-4 flex items-center justify-center gap-1 h-12">
            {[...Array(20)].map((_, i) => (
              <div
                key={i}
                className={`w-1 rounded-full transition-all ${
                  status === 'listening' && isSpeaking
                    ? 'bg-blue-500'
                    : status === 'speaking'
                    ? 'bg-green-500'
                    : 'bg-gray-300'
                }`}
                style={{
                  height: `${
                    status === 'listening' && isSpeaking
                      ? Math.random() * 40 + 10
                      : status === 'speaking'
                      ? Math.random() * 40 + 10
                      : 10
                  }%`,
                  animation:
                    status === 'listening' && isSpeaking
                      ? `wave 0.5s ease-in-out infinite ${i * 0.05}s`
                      : status === 'speaking'
                      ? `wave 0.5s ease-in-out infinite ${i * 0.05}s`
                      : 'none',
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* CSS animations */}
      <style jsx>{`
        @keyframes wave {
          0%, 100% {
            height: 10%;
          }
          50% {
            height: 80%;
          }
        }
      `}</style>
    </div>
  );
}
