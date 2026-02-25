'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

interface TemplateSection {
  id: string;
  section_order: number;
  title: string;
  spoken_text: string;
  media_type: string;
  media_url: string | null;
  media_metadata: any;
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
  template_sections: TemplateSection[];
}

interface MediaItem {
  id: string;
  name: string;
  media_type: string;
  public_url: string;
  file_name: string;
}

const MEDIA_TYPES = ['image', 'video', 'pdf', 'ppt_embed'];

export default function EditTemplatePage() {
  const params = useParams();
  const router = useRouter();
  const templateId = params.templateId as string;

  const [template, setTemplate] = useState<Template | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showSectionModal, setShowSectionModal] = useState(false);
  const [editingSection, setEditingSection] = useState<TemplateSection | null>(null);
  const [mediaLibrary, setMediaLibrary] = useState<MediaItem[]>([]);
  const [showMediaPicker, setShowMediaPicker] = useState(false);

  const [sectionForm, setSectionForm] = useState({
    title: '',
    spoken_text: '',
    media_type: 'image',
    media_url: '',
    duration_seconds: 60,
  });

  const fetchTemplate = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/admin/orientation/templates/${templateId}`);
      const data = await response.json();
      if (data.success) {
        setTemplate(data.data);
      }
    } catch (error) {
      console.error('Error fetching template:', error);
    } finally {
      setLoading(false);
    }
  }, [templateId]);

  const fetchMediaLibrary = async () => {
    try {
      const response = await fetch(`${API_URL}/api/admin/orientation/media`);
      const data = await response.json();
      if (data.success) {
        setMediaLibrary(data.data);
      }
    } catch (error) {
      console.error('Error fetching media:', error);
    }
  };

  useEffect(() => {
    fetchTemplate();
    fetchMediaLibrary();
  }, [fetchTemplate]);

  const saveSection = async () => {
    setSaving(true);
    try {
      if (editingSection) {
        // Update existing section
        const response = await fetch(`${API_URL}/api/admin/orientation/sections/${editingSection.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sectionForm),
        });
        if (response.ok) {
          await fetchTemplate();
        }
      } else {
        // Create new section
        const response = await fetch(`${API_URL}/api/admin/orientation/templates/${templateId}/sections`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sectionForm),
        });
        if (response.ok) {
          await fetchTemplate();
        }
      }
      closeSectionModal();
    } catch (error) {
      console.error('Error saving section:', error);
    } finally {
      setSaving(false);
    }
  };

  const deleteSection = async (sectionId: string) => {
    if (!confirm('Are you sure you want to delete this section?')) return;
    try {
      const response = await fetch(`${API_URL}/api/admin/orientation/sections/${sectionId}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        await fetchTemplate();
      }
    } catch (error) {
      console.error('Error deleting section:', error);
    }
  };

  const openSectionModal = (section?: TemplateSection) => {
    if (section) {
      setEditingSection(section);
      setSectionForm({
        title: section.title,
        spoken_text: section.spoken_text,
        media_type: section.media_type,
        media_url: section.media_url || '',
        duration_seconds: section.duration_seconds,
      });
    } else {
      setEditingSection(null);
      setSectionForm({
        title: '',
        spoken_text: '',
        media_type: 'image',
        media_url: '',
        duration_seconds: 60,
      });
    }
    setShowSectionModal(true);
  };

  const closeSectionModal = () => {
    setShowSectionModal(false);
    setEditingSection(null);
    setSectionForm({
      title: '',
      spoken_text: '',
      media_type: 'image',
      media_url: '',
      duration_seconds: 60,
    });
  };

  const selectMedia = (media: MediaItem) => {
    setSectionForm({ ...sectionForm, media_url: media.public_url, media_type: media.media_type });
    setShowMediaPicker(false);
  };

  const moveSection = async (sectionId: string, direction: 'up' | 'down') => {
    if (!template) return;
    const sections = [...template.template_sections];
    const index = sections.findIndex(s => s.id === sectionId);
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === sections.length - 1)) return;

    const newIndex = direction === 'up' ? index - 1 : index + 1;
    [sections[index], sections[newIndex]] = [sections[newIndex], sections[index]];

    const section_ids = sections.map(s => s.id);
    try {
      await fetch(`${API_URL}/api/admin/orientation/templates/${templateId}/sections/reorder`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section_ids }),
      });
      await fetchTemplate();
    } catch (error) {
      console.error('Error reordering sections:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600"></div>
      </div>
    );
  }

  if (!template) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900">Template not found</h2>
          <Link href="/admin/orientation" className="text-purple-600 hover:underline mt-2 block">
            Back to templates
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/admin/orientation" className="text-gray-500 hover:text-gray-700">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{template.name}</h1>
              <p className="text-sm text-gray-500">{template.description || 'No description'}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-lg font-semibold text-gray-900">Sections ({template.template_sections.length})</h2>
          <button
            onClick={() => openSectionModal()}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Section
          </button>
        </div>

        {template.template_sections.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900">No sections</h3>
            <p className="mt-1 text-sm text-gray-500">Add sections to this template for Pari to present.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {template.template_sections
              .sort((a, b) => a.section_order - b.section_order)
              .map((section, index) => (
                <div key={section.id} className="bg-white rounded-lg shadow-md overflow-hidden">
                  <div className="p-6">
                    <div className="flex items-start gap-4">
                      {/* Order Controls */}
                      <div className="flex flex-col gap-1">
                        <button
                          onClick={() => moveSection(section.id, 'up')}
                          disabled={index === 0}
                          className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                          </svg>
                        </button>
                        <span className="text-center text-sm font-bold text-purple-600">{section.section_order}</span>
                        <button
                          onClick={() => moveSection(section.id, 'down')}
                          disabled={index === template.template_sections.length - 1}
                          className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      </div>

                      {/* Media Preview */}
                      <div className="w-32 h-20 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0">
                        {section.media_url ? (
                          section.media_type === 'image' ? (
                            <img src={section.media_url} alt="" className="w-full h-full object-cover" />
                          ) : section.media_type === 'video' ? (
                            <video src={section.media_url} className="w-full h-full object-cover" />
                          ) : (
                            <div className="text-center">
                              <svg className="w-8 h-8 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                              </svg>
                              <span className="text-xs text-gray-500">{section.media_type.toUpperCase()}</span>
                            </div>
                          )
                        ) : (
                          <span className="text-xs text-gray-400">No media</span>
                        )}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-semibold text-gray-900">{section.title}</h3>
                        <p className="text-sm text-gray-500 mt-1 line-clamp-2">{section.spoken_text}</p>
                        <div className="flex gap-4 mt-2 text-xs text-gray-400">
                          <span className="flex items-center gap-1">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            ~{section.duration_seconds}s
                          </span>
                          <span className="px-2 py-0.5 bg-gray-100 rounded">{section.media_type}</span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex gap-2">
                        <button
                          onClick={() => openSectionModal(section)}
                          className="p-2 text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => deleteSection(section.id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        )}
      </main>

      {/* Section Modal */}
      {showSectionModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">
                {editingSection ? 'Edit Section' : 'Add New Section'}
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Section Title *</label>
                  <input
                    type="text"
                    value={sectionForm.title}
                    onChange={(e) => setSectionForm({ ...sectionForm, title: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="e.g., Company Overview"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Spoken Text (What Pari will say) *</label>
                  <textarea
                    value={sectionForm.spoken_text}
                    onChange={(e) => setSectionForm({ ...sectionForm, spoken_text: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    rows={6}
                    placeholder="Write the content that Pari will speak during this section..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Media Type</label>
                    <select
                      value={sectionForm.media_type}
                      onChange={(e) => setSectionForm({ ...sectionForm, media_type: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    >
                      {MEDIA_TYPES.map((type) => (
                        <option key={type} value={type}>{type.toUpperCase()}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Duration (seconds)</label>
                    <input
                      type="number"
                      value={sectionForm.duration_seconds}
                      onChange={(e) => setSectionForm({ ...sectionForm, duration_seconds: parseInt(e.target.value) || 60 })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Media URL</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={sectionForm.media_url}
                      onChange={(e) => setSectionForm({ ...sectionForm, media_url: e.target.value })}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      placeholder="https://..."
                    />
                    <button
                      type="button"
                      onClick={() => setShowMediaPicker(true)}
                      className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                    >
                      Browse
                    </button>
                  </div>
                </div>

                {/* Media Preview */}
                {sectionForm.media_url && (
                  <div className="p-4 bg-gray-50 rounded-lg">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Preview</label>
                    <div className="w-full h-48 bg-gray-200 rounded-lg overflow-hidden flex items-center justify-center">
                      {sectionForm.media_type === 'image' ? (
                        <img src={sectionForm.media_url} alt="Preview" className="max-w-full max-h-full object-contain" />
                      ) : sectionForm.media_type === 'video' ? (
                        <video src={sectionForm.media_url} controls className="max-w-full max-h-full" />
                      ) : (
                        <div className="text-center text-gray-500">
                          <svg className="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                          </svg>
                          <span>{sectionForm.media_type.toUpperCase()} Preview</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-gray-50 px-6 py-3 flex justify-end gap-3 rounded-b-lg">
              <button
                onClick={closeSectionModal}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveSection}
                disabled={!sectionForm.title || !sectionForm.spoken_text || saving}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {saving && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                {editingSection ? 'Update Section' : 'Add Section'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Media Picker Modal */}
      {showMediaPicker && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[80vh] overflow-hidden flex flex-col">
            <div className="p-4 border-b flex justify-between items-center">
              <h3 className="text-lg font-semibold">Select from Media Library</h3>
              <button onClick={() => setShowMediaPicker(false)} className="text-gray-500 hover:text-gray-700">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {mediaLibrary.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>No media uploaded yet.</p>
                  <Link href="/admin/orientation/media" className="text-purple-600 hover:underline">
                    Go to Media Library to upload files
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-4">
                  {mediaLibrary.map((media) => (
                    <button
                      key={media.id}
                      onClick={() => selectMedia(media)}
                      className="p-2 border rounded-lg hover:border-purple-500 hover:bg-purple-50 transition-colors text-left"
                    >
                      <div className="aspect-video bg-gray-100 rounded mb-2 overflow-hidden flex items-center justify-center">
                        {media.media_type === 'image' ? (
                          <img src={media.public_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs text-gray-500">{media.media_type.toUpperCase()}</span>
                        )}
                      </div>
                      <p className="text-sm font-medium truncate">{media.name}</p>
                      <p className="text-xs text-gray-500">{media.media_type}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
