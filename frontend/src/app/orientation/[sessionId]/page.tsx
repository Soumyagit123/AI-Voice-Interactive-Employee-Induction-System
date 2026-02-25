'use client';

import { use, useEffect, useState, useRef } from 'react';
import AudioPlayer from '@/components/orientation/AudioPlayer';
import VoiceRecorder from '@/components/orientation/VoiceRecorder';
import ProgressBar from '@/components/orientation/ProgressBar';
import VoiceActivation from '@/components/orientation/VoiceActivation';
import RealtimeVoiceChat from '@/components/orientation/RealtimeVoiceChat';

interface Section {
  id: string;
  section_number: number;
  section_title: string;
  content: string;
  audio_url?: string;
}

interface Message {
  type: string;
  payload?: any;
  message?: string;
  timestamp?: string;
}

export default function OrientationSession({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params);

  // WebSocket & Connection
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  // Session State
  const [sections, setSections] = useState<Section[]>([]);
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [currentAudioUrl, setCurrentAudioUrl] = useState<string | null>(null);

  // Question State
  const [questionText, setQuestionText] = useState('');
  const [questionsAsked, setQuestionsAsked] = useState(0);
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false);

  // UI State
  const [isWaitingForQuestions, setIsWaitingForQuestions] = useState(false);
  const [waitTimeRemaining, setWaitTimeRemaining] = useState(60);
  const [transcript, setTranscript] = useState<Message[]>([]);
  const [voiceActivationEnabled, setVoiceActivationEnabled] = useState(true); // Enable wake word by default
  const [audioEnabled, setAudioEnabled] = useState(false); // Track if user has interacted
  const [useRealtimeVoice, setUseRealtimeVoice] = useState(true); // Use new Realtime Voice API by default

  // Document Upload State
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadForm, setUploadForm] = useState({
    title: '',
    category: 'HR Policies',
  });

  // Enable audio on first user interaction
  useEffect(() => {
    const enableAudio = async () => {
      // Create a silent audio context to unlock audio playback
      try {
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        const buffer = audioContext.createBuffer(1, 1, 22050);
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(audioContext.destination);
        source.start(0);

        await audioContext.resume();
        setAudioEnabled(true);
        console.log('✅ Audio unlocked - user interaction detected');
      } catch (error) {
        console.error('Failed to unlock audio:', error);
        setAudioEnabled(true); // Still mark as enabled to attempt playback
      }
    };

    // Listen for any click, keypress, or touch
    document.addEventListener('click', enableAudio, { once: true });
    document.addEventListener('keypress', enableAudio, { once: true });
    document.addEventListener('touchstart', enableAudio, { once: true });

    return () => {
      document.removeEventListener('click', enableAudio);
      document.removeEventListener('keypress', enableAudio);
      document.removeEventListener('touchstart', enableAudio);
    };
  }, []);

  // Load sections on mount
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/orientation/sections`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setSections(data.data);
        }
      })
      .catch((error) => console.error('Error loading sections:', error));
  }, []);

  // WebSocket connection
  useEffect(() => {
    const ws = new WebSocket(`${process.env.NEXT_PUBLIC_WS_URL}/ws/orientation`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('WebSocket connected');
      setWsConnected(true);
      ws.send(JSON.stringify({
        type: 'join_session',
        payload: { sessionId }
      }));
      addToTranscript({ type: 'system', message: 'Connected to orientation session' });
    };

    ws.onmessage = (event) => {
      const data: Message = JSON.parse(event.data);
      console.log('Received:', data);
      handleWebSocketMessage(data);
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected');
      setWsConnected(false);
      addToTranscript({ type: 'system', message: 'Disconnected from session' });
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      addToTranscript({ type: 'error', message: 'Connection error occurred' });
    };

    return () => {
      ws.close();
    };
  }, [sessionId]);

  // Handle WebSocket messages
  const handleWebSocketMessage = (data: Message) => {
    switch (data.type) {
      case 'welcome':
        addToTranscript(data);
        break;

      case 'session_joined':
        addToTranscript({ type: 'system', message: `Joined session successfully` });
        break;

      case 'section_start':
        if (data.payload) {
          setCurrentSectionIndex(data.payload.sectionNumber - 1);
          setCurrentAudioUrl(`${process.env.NEXT_PUBLIC_API_URL}${data.payload.audioUrl}`);
          addToTranscript({
            type: 'section',
            message: `📚 Section ${data.payload.sectionNumber}: ${data.payload.title}`,
          });
        }
        break;

      case 'waiting_for_questions':
        setIsWaitingForQuestions(true);
        setWaitTimeRemaining(data.payload?.duration || 60);
        addToTranscript({
          type: 'system',
          message: '⏱️ Waiting for questions (60 seconds)...',
        });
        break;

      case 'question_asked':
        setQuestionsAsked((prev) => prev + 1);
        if (data.payload?.question) {
          addToTranscript({
            type: 'question',
            message: `❓ Question: ${data.payload.question.question_text}`,
          });
        }
        break;

      case 'question_answered':
        if (data.payload) {
          setCurrentAudioUrl(`${process.env.NEXT_PUBLIC_API_URL}${data.payload.audioUrl}`);
          const sources = data.payload.sources && data.payload.sources.length > 0
            ? `\n📚 Sources: ${data.payload.sources.join(', ')}`
            : '';
          addToTranscript({
            type: 'answer',
            message: `💡 Answer: ${data.payload.answer}${sources}`,
          });
        }
        break;

      case 'session_resumed':
        setIsWaitingForQuestions(false);
        // Don't show "resuming" message - just silently ready for next question
        break;

      case 'orientation_complete':
        addToTranscript({
          type: 'system',
          message: '🎉 Orientation completed successfully!',
        });
        break;

      case 'error':
        addToTranscript({
          type: 'error',
          message: `❌ Error: ${data.message || 'Unknown error'}`,
        });
        break;

      default:
        addToTranscript(data);
    }
  };

  // Add message to transcript
  const addToTranscript = (msg: Message) => {
    setTranscript((prev) => [...prev, { ...msg, timestamp: new Date().toISOString() }]);
  };

  // Submit text question
  const submitTextQuestion = () => {
    if (!questionText.trim() || !wsRef.current) return;

    wsRef.current.send(JSON.stringify({
      type: 'submit_question',
      payload: {
        sessionId,
        employeeId: 'demo-employee-id', // In production, get from auth
        questionText,
        isVoice: false,
        sectionNumber: currentSectionIndex + 1,
      },
    }));

    setQuestionText('');
  };

  // Handle voice recording complete
  const handleVoiceRecording = async (audioBlob: Blob) => {
    // Convert blob to base64
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Audio = (reader.result as string).split(',')[1];

      if (wsRef.current) {
        wsRef.current.send(JSON.stringify({
          type: 'submit_question',
          payload: {
            sessionId,
            employeeId: 'demo-employee-id',
            questionText: '', // Will be transcribed by backend
            isVoice: true,
            audioBlob: base64Audio,
            sectionNumber: currentSectionIndex + 1,
          },
        }));
      }
    };
    reader.readAsDataURL(audioBlob);
    setShowVoiceRecorder(false);
  };

  // Handle transcription complete
  const handleTranscription = (text: string) => {
    setQuestionText(text);
    setShowVoiceRecorder(false);
  };

  // Handle file upload
  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFile) {
      alert('Please select a file');
      return;
    }

    if (!uploadForm.title) {
      alert('Please enter a document title');
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('title', uploadForm.title);
      formData.append('category', uploadForm.category);

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/documents/upload`, {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (result.success) {
        addToTranscript({
          type: 'system',
          message: `✅ Document uploaded! "${uploadForm.title}" - ${result.data.chunksCreated} chunks created. You can now ask questions about it!`,
        });

        // Reset form
        setSelectedFile(null);
        setUploadForm({ title: '', category: 'HR Policies' });
        setShowUpload(false);

        // Reset file input
        const fileInput = document.getElementById('file-upload-input') as HTMLInputElement;
        if (fileInput) fileInput.value = '';
      } else {
        addToTranscript({
          type: 'error',
          message: `❌ Upload failed: ${result.error}`,
        });
      }
    } catch (error: any) {
      console.error('Upload error:', error);
      addToTranscript({
        type: 'error',
        message: `❌ Upload failed: ${error.message}`,
      });
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      // Auto-fill title from filename
      if (!uploadForm.title) {
        const filename = file.name.replace(/\.[^/.]+$/, '');
        setUploadForm({ ...uploadForm, title: filename });
      }
    }
  };

  // Handle voice activation question (from "Hello Assistant")
  const handleVoiceActivationQuestion = async (questionText: string) => {
    if (!wsRef.current || !questionText.trim()) return;

    console.log('🎤 Voice activated question:', questionText);

    // Enable audio playback on first voice interaction (fixes autoplay policy)
    if (!audioEnabled) {
      try {
        // Create AudioContext to unlock audio
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        const buffer = audioContext.createBuffer(1, 1, 22050);
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(audioContext.destination);
        source.start(0);
        await audioContext.resume();

        setAudioEnabled(true);
        console.log('✅ Audio unlocked via voice interaction');
      } catch (e) {
        console.log('⚠️ Could not unlock audio:', e);
      }
    }

    // Send directly via WebSocket (no recording needed - already transcribed)
    wsRef.current.send(JSON.stringify({
      type: 'submit_question',
      payload: {
        sessionId,
        employeeId: 'demo-employee-id',
        questionText,
        isVoice: false, // Already transcribed by Web Speech API
        sectionNumber: currentSectionIndex + 1,
      },
    }));

    // Add to transcript
    addToTranscript({
      type: 'question',
      message: `You asked: "${questionText}"`,
    });

    setQuestionsAsked(prev => prev + 1);
  };

  const currentSection = sections[currentSectionIndex];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">Orientation Session</h1>
              <p className="text-gray-600 mt-1">Session: {sessionId}</p>
              {currentSection && (
                <p className="text-indigo-600 font-semibold mt-2">
                  {currentSection.section_title}
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowUpload(!showUpload)}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition text-sm font-medium flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
                  <path d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1V5a1 1 0 00-1-1H3zM14 7a1 1 0 00-1 1v6.05A2.5 2.5 0 0115.95 16H17a1 1 0 001-1v-5a1 1 0 00-.293-.707l-2-2A1 1 0 0015 7h-1z" />
                </svg>
                Upload Document
              </button>
              <div className={`w-3 h-3 rounded-full ${wsConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
              <span className="text-sm font-medium text-gray-600">
                {wsConnected ? 'Live' : 'Disconnected'}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          {sections.length > 0 && (
            <div className="mt-6">
              <ProgressBar
                currentSection={currentSectionIndex + 1}
                totalSections={sections.length}
                questionsAsked={questionsAsked}
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Player Section */}
          <div className="lg:col-span-2 space-y-6">
            {/* Audio Player */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4 text-gray-800">Audio Player</h2>
              <AudioPlayer
                audioUrl={currentAudioUrl}
                autoPlay={true}
                onEnded={() => {
                  console.log('Audio ended');
                  // Automatically start question wait period
                }}
              />
            </div>

            {/* Question Section */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold mb-4 text-gray-800">Ask a Question</h3>

              {isWaitingForQuestions && (
                <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <div className="flex items-center gap-2 text-yellow-800">
                    <svg className="w-5 h-5 animate-pulse" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                    </svg>
                    <span className="font-medium">
                      Time remaining: {waitTimeRemaining}s
                    </span>
                  </div>
                </div>
              )}

              {!showVoiceRecorder ? (
                <>
                  <div className="flex gap-2 mb-3">
                    <input
                      type="text"
                      value={questionText}
                      onChange={(e) => setQuestionText(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && submitTextQuestion()}
                      placeholder="Type your question..."
                      className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                    <button
                      onClick={submitTextQuestion}
                      disabled={!questionText.trim()}
                      className="bg-indigo-600 text-white px-6 py-3 rounded-lg hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition"
                    >
                      Send
                    </button>
                  </div>

                  <div className="flex justify-center">
                    <button
                      onClick={() => setShowVoiceRecorder(true)}
                      className="flex items-center gap-2 px-4 py-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                    >
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
                      </svg>
                      Or ask by voice
                    </button>
                  </div>
                </>
              ) : (
                <div>
                  <VoiceRecorder
                    onRecordingComplete={handleVoiceRecording}
                    onTranscriptionComplete={handleTranscription}
                  />
                  <button
                    onClick={() => setShowVoiceRecorder(false)}
                    className="mt-3 w-full px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Transcript Section */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-lg p-6 sticky top-8">
              <h2 className="text-xl font-semibold mb-4 text-gray-800">Live Transcript</h2>
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                {transcript.length === 0 ? (
                  <p className="text-gray-500 text-sm text-center py-8">
                    Waiting for orientation to start...
                  </p>
                ) : (
                  transcript.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg text-sm ${
                        msg.type === 'error'
                          ? 'bg-red-50 text-red-800 border border-red-200'
                          : msg.type === 'question'
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : msg.type === 'answer'
                          ? 'bg-green-50 text-green-800 border border-green-200'
                          : msg.type === 'section'
                          ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          : 'bg-gray-50 text-gray-700 border border-gray-200'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.message || JSON.stringify(msg, null, 2)}</p>
                      {msg.timestamp && (
                        <p className="text-xs opacity-60 mt-1">
                          {new Date(msg.timestamp).toLocaleTimeString()}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Voice System - Choose between old Wake Word system or new Realtime Voice API */}
      {useRealtimeVoice ? (
        <RealtimeVoiceChat
          sessionId={sessionId}
          employeeId="employee-demo"
          isEnabled={voiceActivationEnabled && wsConnected}
          onConversationUpdate={(conversation) => {
            console.log('Conversation update:', conversation);
            // You can handle conversation updates here if needed
          }}
        />
      ) : (
        <VoiceActivation
          wakeWord="hello assistant"
          onQuestionDetected={handleVoiceActivationQuestion}
          isEnabled={voiceActivationEnabled && wsConnected}
        />
      )}

      {/* Document Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-gray-800">📤 Upload Document</h2>
              <button
                onClick={() => setShowUpload(false)}
                className="text-gray-400 hover:text-gray-600 transition"
              >
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            </div>

            <form onSubmit={handleFileUpload} className="space-y-4">
              {/* File Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select File (All types accepted) *
                </label>
                <input
                  id="file-upload-input"
                  type="file"
                  onChange={handleFileChange}
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-indigo-500 transition"
                  required
                  disabled={uploading}
                />
                {selectedFile && (
                  <p className="text-xs text-green-600 mt-1">
                    ✓ Selected: {selectedFile.name}
                  </p>
                )}
              </div>

              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Document Title *
                </label>
                <input
                  type="text"
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                  placeholder="e.g., Leave Policy 2024"
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-indigo-500 transition"
                  required
                  disabled={uploading}
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Category *
                </label>
                <select
                  value={uploadForm.category}
                  onChange={(e) => setUploadForm({ ...uploadForm, category: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-indigo-500 transition"
                  required
                  disabled={uploading}
                >
                  <option>HR Policies</option>
                  <option>Benefits</option>
                  <option>Leave & Time Off</option>
                  <option>Code of Conduct</option>
                  <option>Compensation</option>
                  <option>Remote Work</option>
                  <option>Training & Development</option>
                  <option>Other</option>
                </select>
              </div>

              {/* Info Box */}
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-xs text-blue-800">
                  <strong>ℹ️ How it works:</strong> Your document will be parsed, chunked, and converted to vector embeddings. The AI will then be able to answer questions about it!
                </p>
              </div>

              {/* Submit Button */}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="flex-1 px-4 py-3 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium"
                  disabled={uploading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !selectedFile}
                  className="flex-1 bg-indigo-600 text-white py-3 rounded-lg hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition font-medium"
                >
                  {uploading ? '⏳ Uploading...' : '📤 Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
