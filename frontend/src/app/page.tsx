'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function Home() {
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Test backend connection
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/test`)
      .then((res) => res.json())
      .then(() => setIsConnected(true))
      .catch(() => setIsConnected(false));
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4 relative">
      {/* Admin Button - Top Right */}
      <Link
        href="/admin/orientation"
        className="absolute top-4 right-4 px-4 py-2 bg-white/90 backdrop-blur-sm text-gray-700 rounded-lg shadow-md hover:bg-white hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        Admin
      </Link>

      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-xl p-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            AI Interactive Employee Induction System
          </h1>
          <p className="text-xl text-gray-600 mb-8">
            Smart Virtual Assistant for New Hires
          </p>

          <div className="flex items-center justify-center gap-2 mb-8">
            <div
              className={`w-3 h-3 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'
                }`}
            />
            <span className="text-sm text-gray-600">
              Backend {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>

          <div className="space-y-4">
            <Link
              href="/voice"
              className="block w-full bg-indigo-600 text-white py-4 px-6 rounded-lg hover:bg-indigo-700 transition font-semibold text-lg"
            >
              Start Induction Program
            </Link>
            <p className="text-sm text-gray-600 text-center -mt-2">
              Interactive AI-powered onboarding with wake word activation
            </p>
          </div>

          <div className="mt-12 grid grid-cols-3 gap-6 text-center">
            <div className="p-4">
              <div className="text-3xl mb-2">🎙️</div>
              <div className="text-sm text-gray-600">AI Voice Host</div>
            </div>
            <div className="p-4">
              <div className="text-3xl mb-2">💬</div>
              <div className="text-sm text-gray-600">Interactive Q&A</div>
            </div>
            <div className="p-4">
              <div className="text-3xl mb-2">📊</div>
              <div className="text-sm text-gray-600">Progress Tracking</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
