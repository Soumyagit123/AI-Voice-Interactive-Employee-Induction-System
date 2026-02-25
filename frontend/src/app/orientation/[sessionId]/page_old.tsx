'use client';

import { use, useEffect, useState } from 'react';

export default function OrientationSession({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params);
  const [wsConnected, setWsConnected] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);

  useEffect(() => {
    // Connect to WebSocket
    const ws = new WebSocket(`${process.env.NEXT_PUBLIC_WS_URL}/ws/orientation`);

    ws.onopen = () => {
      console.log('WebSocket connected');
      setWsConnected(true);
      ws.send(JSON.stringify({ type: 'join_session', sessionId }));
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log('Received:', data);
      setMessages((prev) => [...prev, JSON.stringify(data, null, 2)]);
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected');
      setWsConnected(false);
    };

    return () => {
      ws.close();
    };
  }, [sessionId]);

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-3xl font-bold">Orientation Session</h1>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-red-500'}`} />
              <span className="text-sm text-gray-600">{wsConnected ? 'Connected' : 'Disconnected'}</span>
            </div>
          </div>
          <p className="text-gray-600">Session ID: {sessionId}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Player Section */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Orientation Player</h2>

              {/* Waveform Placeholder */}
              <div className="bg-gray-100 rounded-lg p-8 mb-4 h-32 flex items-center justify-center">
                <p className="text-gray-500">Audio Waveform</p>
              </div>

              {/* Controls */}
              <div className="flex items-center justify-center gap-4 mb-4">
                <button className="bg-gray-200 hover:bg-gray-300 rounded-full p-3">
                  ⏮️
                </button>
                <button className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-full p-4 text-2xl">
                  ▶️
                </button>
                <button className="bg-gray-200 hover:bg-gray-300 rounded-full p-3">
                  ⏭️
                </button>
              </div>

              {/* Question Input */}
              <div className="mt-6">
                <h3 className="text-lg font-semibold mb-2">Ask a Question</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Type your question..."
                    className="flex-1 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700">
                    Send
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Transcript Section */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Live Transcript</h2>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {messages.length === 0 ? (
                  <p className="text-gray-500 text-sm">Waiting for orientation to start...</p>
                ) : (
                  messages.map((msg, idx) => (
                    <div key={idx} className="text-xs bg-gray-50 p-2 rounded">
                      <pre className="whitespace-pre-wrap">{msg}</pre>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
