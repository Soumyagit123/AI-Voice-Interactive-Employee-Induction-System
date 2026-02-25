'use client';

import React from 'react';

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export type AgentStatus = 'idle' | 'listening' | 'speaking' | 'thinking';

interface StatusIndicatorProps {
  connectionStatus: ConnectionStatus;
  agentStatus: AgentStatus;
  errorMessage?: string;
}

/**
 * Status Indicator Component
 * Shows connection and agent status
 */
export function StatusIndicator({
  connectionStatus,
  agentStatus,
  errorMessage,
}: StatusIndicatorProps) {
  // Get connection status config
  const getConnectionConfig = () => {
    switch (connectionStatus) {
      case 'connecting':
        return {
          color: 'bg-yellow-500',
          text: 'Connecting...',
          pulse: true,
        };
      case 'connected':
        return {
          color: 'bg-green-500',
          text: 'Connected',
          pulse: false,
        };
      case 'error':
        return {
          color: 'bg-red-500',
          text: 'Error',
          pulse: false,
        };
      default:
        return {
          color: 'bg-gray-400',
          text: 'Disconnected',
          pulse: false,
        };
    }
  };

  // Get agent status config
  const getAgentConfig = () => {
    switch (agentStatus) {
      case 'listening':
        return {
          icon: (
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
              />
            </svg>
          ),
          text: 'Listening',
          color: 'text-blue-600 bg-blue-50',
          animation: 'animate-pulse',
        };
      case 'speaking':
        return {
          icon: (
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
              />
            </svg>
          ),
          text: 'Speaking',
          color: 'text-green-600 bg-green-50',
          animation: '',
        };
      case 'thinking':
        return {
          icon: (
            <svg
              className="w-5 h-5 animate-spin"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          ),
          text: 'Processing',
          color: 'text-yellow-600 bg-yellow-50',
          animation: '',
        };
      default:
        return {
          icon: (
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 12h.01M12 12h.01M16 12h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          ),
          text: 'Ready',
          color: 'text-gray-600 bg-gray-50',
          animation: '',
        };
    }
  };

  const connectionConfig = getConnectionConfig();
  const agentConfig = getAgentConfig();

  return (
    <div className="flex flex-col gap-2">
      {/* Connection Status */}
      <div className="flex items-center gap-2 text-sm">
        <div className="flex items-center gap-1.5">
          <div
            className={`w-2.5 h-2.5 rounded-full ${connectionConfig.color} ${
              connectionConfig.pulse ? 'animate-pulse' : ''
            }`}
          />
          <span className="text-gray-600">{connectionConfig.text}</span>
        </div>
      </div>

      {/* Agent Status */}
      {connectionStatus === 'connected' && (
        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${agentConfig.color} ${agentConfig.animation}`}
        >
          {agentConfig.icon}
          <span className="text-sm font-medium">{agentConfig.text}</span>
        </div>
      )}

      {/* Error Message */}
      {errorMessage && (
        <div className="flex items-center gap-2 px-3 py-2 bg-red-50 text-red-700 rounded-lg text-sm">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
