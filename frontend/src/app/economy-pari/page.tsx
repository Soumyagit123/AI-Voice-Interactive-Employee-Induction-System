'use client';

import React from 'react';
import { EconomyOrientationVoiceAgent } from './EconomyOrientationVoiceAgent';

/**
 * Economy Pari Page
 * Same HR orientation experience but 10x cheaper
 */
export default function EconomyPariPage() {
  const handleComplete = () => {
    console.log('🎉 Economy orientation completed!');
  };

  const handleError = (error: string) => {
    console.error('❌ Economy orientation error:', error);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-emerald-950 to-gray-900 flex flex-col">
      {/* Header */}
      <header className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 flex items-center justify-center text-white font-bold">
            P
          </div>
          <div>
            <h1 className="text-lg font-semibold text-white">Pari - Economy Mode</h1>
            <p className="text-xs text-emerald-300/80">HR Orientation Voice Assistant (10x cheaper)</p>
          </div>
        </div>
        <a
          href="/voice"
          className="text-sm text-emerald-300 hover:text-emerald-200 transition-colors"
        >
          ← Back to Voice
        </a>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 flex flex-col">
        <div className="flex-1 max-w-6xl mx-auto w-full">
          <EconomyOrientationVoiceAgent
            employeeId="economy-test-user"
            employeeName="Test User"
            onComplete={handleComplete}
            onError={handleError}
          />
        </div>
      </main>

      {/* Footer with Cost Comparison */}
      <footer className="p-4 text-center">
        <div className="text-xs text-emerald-300/60 space-y-1">
          <p>💰 Cost Comparison:</p>
          <p>Realtime API: ~$4-5 per session | Economy Mode: ~$0.20-0.50 per session</p>
          <p>Uses: Whisper ($0.006/min) + GPT-4o-mini ($0.15-0.60/1M tokens) + TTS ($0.015/1K chars)</p>
        </div>
      </footer>
    </div>
  );
}
