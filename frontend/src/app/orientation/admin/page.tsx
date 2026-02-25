'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import axios from 'axios';

interface Session {
  id: string;
  session_code: string;
  session_date: string;
  session_time: string;
  status: string;
  created_at: string;
  total_employees: number;
  questions_asked: number;
}

interface Employee {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  department: string;
  status: string;
}

export default function OrientationAdmin() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'sessions' | 'employees'>('sessions');

  // New session form
  const [newSession, setNewSession] = useState({
    session_date: '',
    session_time: '',
    created_by: 'admin',
  });

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

  useEffect(() => {
    if (activeTab === 'sessions') {
      fetchSessions();
    } else {
      fetchEmployees();
    }
  }, [activeTab]);

  const fetchSessions = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_URL}/api/sessions`);
      setSessions(response.data.data || []);
    } catch (error) {
      console.error('Failed to fetch sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_URL}/api/employees`);
      setEmployees(response.data.data || []);
    } catch (error) {
      console.error('Failed to fetch employees:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/api/sessions`, newSession);
      alert('✅ Session created successfully!');
      setNewSession({ session_date: '', session_time: '', created_by: 'admin' });
      fetchSessions();
    } catch (error) {
      console.error('Failed to create session:', error);
      alert('❌ Failed to create session');
    }
  };

  const handleStartOrientation = async (sessionId: string) => {
    try {
      await axios.post(`${API_URL}/api/orientation/start`, { sessionId });
      alert('✅ Orientation started!');
      fetchSessions();
    } catch (error) {
      console.error('Failed to start orientation:', error);
      alert('❌ Failed to start orientation');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">
                🎙️ Orientation Admin Dashboard
              </h1>
              <p className="text-gray-600 mt-2">
                Manage orientation sessions and employee onboarding
              </p>
            </div>
            <Link
              href="/"
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition"
            >
              ← Back to Home
            </Link>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-lg mb-8">
          <div className="flex border-b">
            <button
              onClick={() => setActiveTab('sessions')}
              className={`flex-1 py-4 px-6 font-semibold transition ${
                activeTab === 'sessions'
                  ? 'border-b-4 border-blue-500 text-blue-600'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              📅 Sessions
            </button>
            <button
              onClick={() => setActiveTab('employees')}
              className={`flex-1 py-4 px-6 font-semibold transition ${
                activeTab === 'employees'
                  ? 'border-b-4 border-blue-500 text-blue-600'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              👥 Employees
            </button>
          </div>

          {/* Tab Content */}
          <div className="p-6">
            {activeTab === 'sessions' && (
              <div>
                {/* Create New Session Form */}
                <div className="bg-blue-50 rounded-lg p-6 mb-6">
                  <h2 className="text-xl font-bold text-gray-800 mb-4">
                    Create New Session
                  </h2>
                  <form onSubmit={handleCreateSession} className="flex gap-4">
                    <input
                      type="date"
                      value={newSession.session_date}
                      onChange={(e) =>
                        setNewSession({ ...newSession, session_date: e.target.value })
                      }
                      className="px-4 py-2 border rounded-lg flex-1"
                      required
                    />
                    <input
                      type="time"
                      value={newSession.session_time}
                      onChange={(e) =>
                        setNewSession({ ...newSession, session_time: e.target.value })
                      }
                      className="px-4 py-2 border rounded-lg flex-1"
                      required
                    />
                    <button
                      type="submit"
                      className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition font-semibold"
                    >
                      Create Session
                    </button>
                  </form>
                </div>

                {/* Sessions List */}
                {loading ? (
                  <div className="text-center py-8 text-gray-500">Loading sessions...</div>
                ) : sessions.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No sessions found. Create one above!
                  </div>
                ) : (
                  <div className="space-y-4">
                    {sessions.map((session) => (
                      <div
                        key={session.id}
                        className="border rounded-lg p-4 hover:shadow-md transition"
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className="text-lg font-bold text-gray-800">
                              {session.session_code}
                            </h3>
                            <p className="text-gray-600 text-sm mt-1">
                              📅 {new Date(session.session_date).toLocaleDateString()} at{' '}
                              {session.session_time}
                            </p>
                            <div className="flex gap-4 mt-2 text-sm text-gray-600">
                              <span>👥 {session.total_employees} participants</span>
                              <span>❓ {session.questions_asked} questions</span>
                              <span
                                className={`font-semibold ${
                                  session.status === 'completed'
                                    ? 'text-green-600'
                                    : session.status === 'in_progress'
                                    ? 'text-blue-600'
                                    : 'text-gray-600'
                                }`}
                              >
                                {session.status.toUpperCase()}
                              </span>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            {session.status === 'scheduled' && (
                              <button
                                onClick={() => handleStartOrientation(session.id)}
                                className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition"
                              >
                                ▶️ Start
                              </button>
                            )}
                            <Link
                              href={`/orientation/${session.id}`}
                              className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
                            >
                              View
                            </Link>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'employees' && (
              <div>
                {loading ? (
                  <div className="text-center py-8 text-gray-500">Loading employees...</div>
                ) : employees.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">No employees found.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="bg-gray-100">
                          <th className="px-4 py-2 text-left">Name</th>
                          <th className="px-4 py-2 text-left">Email</th>
                          <th className="px-4 py-2 text-left">Department</th>
                          <th className="px-4 py-2 text-left">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {employees.map((employee) => (
                          <tr key={employee.id} className="border-b hover:bg-gray-50">
                            <td className="px-4 py-3">
                              {employee.first_name} {employee.last_name}
                            </td>
                            <td className="px-4 py-3 text-gray-600">{employee.email}</td>
                            <td className="px-4 py-3 text-gray-600">{employee.department}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                                  employee.status === 'completed'
                                    ? 'bg-green-100 text-green-700'
                                    : employee.status === 'in_progress'
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-gray-100 text-gray-700'
                                }`}
                              >
                                {employee.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
