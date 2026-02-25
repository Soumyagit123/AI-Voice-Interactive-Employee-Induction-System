'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

interface TemplateSection {
  id: string;
  section_order: number;
  title: string;
  spoken_text: string;
  media_type: string;
  media_url: string | null;
  duration_seconds: number;
  is_active: boolean;
}

interface Template {
  id: string;
  name: string;
  description: string | null;
  department: string | null;
  role_type: string | null;
  is_default: boolean;
  is_active: boolean;
  created_at: string;
  template_sections: TemplateSection[];
}

export default function OrientationAdminPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTemplate, setNewTemplate] = useState({
    name: '',
    description: '',
    department: '',
    role_type: '',
    is_default: false,
  });

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async () => {
    try {
      const response = await fetch(`${API_URL}/api/admin/orientation/templates`);
      const data = await response.json();
      if (data.success) {
        setTemplates(data.data);
      }
    } catch (error) {
      console.error('Error fetching templates:', error);
    } finally {
      setLoading(false);
    }
  };

  const createTemplate = async () => {
    try {
      const response = await fetch(`${API_URL}/api/admin/orientation/templates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTemplate),
      });
      const data = await response.json();
      if (data.success) {
        setTemplates([data.data, ...templates]);
        setShowCreateModal(false);
        setNewTemplate({ name: '', description: '', department: '', role_type: '', is_default: false });
      }
    } catch (error) {
      console.error('Error creating template:', error);
    }
  };

  const deleteTemplate = async (id: string) => {
    if (!confirm('Are you sure you want to delete this template?')) return;
    try {
      const response = await fetch(`${API_URL}/api/admin/orientation/templates/${id}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        setTemplates(templates.filter(t => t.id !== id));
      }
    } catch (error) {
      console.error('Error deleting template:', error);
    }
  };

  const toggleActive = async (template: Template) => {
    try {
      const response = await fetch(`${API_URL}/api/admin/orientation/templates/${template.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !template.is_active }),
      });
      const data = await response.json();
      if (data.success) {
        setTemplates(templates.map(t => t.id === template.id ? { ...t, is_active: !t.is_active } : t));
      }
    } catch (error) {
      console.error('Error updating template:', error);
    }
  };

  const setAsDefault = async (template: Template) => {
    try {
      const response = await fetch(`${API_URL}/api/admin/orientation/templates/${template.id}/set-default`, {
        method: 'POST',
      });
      const data = await response.json();
      if (data.success) {
        // Update all templates - remove default from others, set this one as default
        setTemplates(templates.map(t => ({
          ...t,
          is_default: t.id === template.id,
          is_active: t.id === template.id ? true : t.is_active, // Also activate it
        })));
      }
    } catch (error) {
      console.error('Error setting default template:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Orientation Admin</h1>
              <p className="text-sm text-gray-500">Manage orientation templates and content</p>
            </div>
            <div className="flex gap-3">
              <Link
                href="/admin/orientation/media"
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Media Library
              </Link>
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
              >
                + New Template
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {templates.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900">No templates</h3>
            <p className="mt-1 text-sm text-gray-500">Get started by creating a new orientation template.</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-4 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
            >
              Create Template
            </button>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {templates.map((template) => (
              <div
                key={template.id}
                className={`bg-white rounded-lg shadow-md overflow-hidden ${template.is_default ? 'ring-2 ring-purple-500' : ''}`}
              >
                {/* Active for Pari Banner */}
                {template.is_default && (
                  <div className="bg-gradient-to-r from-purple-600 to-pink-500 px-4 py-2 text-white text-sm font-medium flex items-center gap-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                    Active for Pari Voice Agent
                  </div>
                )}

                <div className="p-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">{template.name}</h3>
                      {template.description && (
                        <p className="text-sm text-gray-500 mt-1">{template.description}</p>
                      )}
                    </div>
                    <span className={`px-2 py-1 text-xs rounded-full ${template.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {template.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="mt-4 flex gap-4 text-sm text-gray-500">
                    {template.department && (
                      <span className="flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                        {template.department}
                      </span>
                    )}
                    {template.role_type && (
                      <span className="flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                        {template.role_type}
                      </span>
                    )}
                  </div>

                  <div className="mt-4">
                    <span className="text-sm text-gray-500">
                      {template.template_sections.length} sections
                    </span>
                  </div>

                  {/* Use for Pari Button */}
                  {!template.is_default && template.is_active && template.template_sections.length > 0 && (
                    <button
                      onClick={() => setAsDefault(template)}
                      className="mt-4 w-full py-2 px-4 bg-gradient-to-r from-purple-600 to-pink-500 text-white rounded-lg hover:opacity-90 transition-opacity flex items-center justify-center gap-2 font-medium"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                      </svg>
                      Use for Pari Orientation
                    </button>
                  )}

                  {!template.is_active && (
                    <p className="mt-4 text-sm text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
                      Activate this template to use with Pari
                    </p>
                  )}

                  {template.template_sections.length === 0 && (
                    <p className="mt-4 text-sm text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
                      Add sections to use this template
                    </p>
                  )}
                </div>

                <div className="bg-gray-50 px-6 py-3 flex justify-between items-center">
                  <button
                    onClick={() => toggleActive(template)}
                    className={`text-sm ${template.is_active ? 'text-red-600 hover:text-red-700' : 'text-green-600 hover:text-green-700'}`}
                  >
                    {template.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <div className="flex gap-3">
                    <Link
                      href={`/admin/orientation/${template.id}`}
                      className="text-sm text-purple-600 hover:text-purple-700 font-medium"
                    >
                      Edit Sections
                    </Link>
                    {!template.is_default && (
                      <button
                        onClick={() => deleteTemplate(template.id)}
                        className="text-sm text-red-600 hover:text-red-700"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Create Template Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Create New Template</h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Template Name *</label>
                  <input
                    type="text"
                    value={newTemplate.name}
                    onChange={(e) => setNewTemplate({ ...newTemplate, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="e.g., Engineering Onboarding"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    value={newTemplate.description}
                    onChange={(e) => setNewTemplate({ ...newTemplate, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    rows={2}
                    placeholder="Brief description of this template"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                    <input
                      type="text"
                      value={newTemplate.department}
                      onChange={(e) => setNewTemplate({ ...newTemplate, department: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      placeholder="e.g., Engineering"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Role Type</label>
                    <input
                      type="text"
                      value={newTemplate.role_type}
                      onChange={(e) => setNewTemplate({ ...newTemplate, role_type: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      placeholder="e.g., Full-time"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="is_default"
                    checked={newTemplate.is_default}
                    onChange={(e) => setNewTemplate({ ...newTemplate, is_default: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
                  />
                  <label htmlFor="is_default" className="text-sm text-gray-700">Set as default template</label>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 px-6 py-3 flex justify-end gap-3 rounded-b-lg">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={createTemplate}
                disabled={!newTemplate.name}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Create Template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
