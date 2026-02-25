'use client';

import { useState, useEffect } from 'react';

interface Document {
  sourceFile: string;
  title: string;
  category: string;
  subcategory?: string;
  chunks: Array<{
    id: string;
    title: string;
    contentLength: number;
  }>;
  uploadedAt: string;
}

export default function DocumentsAdmin() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    category: 'HR Policies',
    subcategory: '',
  });

  // Fetch documents on mount
  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/documents`);
      const data = await response.json();
      if (data.success) {
        setDocuments(data.data);
      }
    } catch (error) {
      console.error('Error fetching documents:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      // Auto-fill title from filename
      if (!formData.title) {
        const filename = e.target.files[0].name.replace(/\.[^/.]+$/, ''); // Remove extension
        setFormData({ ...formData, title: filename });
      }
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFile) {
      alert('Please select a file');
      return;
    }

    if (!formData.title || !formData.category) {
      alert('Please fill in all required fields');
      return;
    }

    setUploading(true);

    try {
      const data = new FormData();
      data.append('file', selectedFile);
      data.append('title', formData.title);
      data.append('category', formData.category);
      if (formData.subcategory) {
        data.append('subcategory', formData.subcategory);
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/documents/upload`, {
        method: 'POST',
        body: data,
      });

      const result = await response.json();

      if (result.success) {
        alert(`Document uploaded successfully! Created ${result.data.chunksCreated} chunks.`);
        setSelectedFile(null);
        setFormData({ title: '', category: 'HR Policies', subcategory: '' });
        // Reset file input
        const fileInput = document.getElementById('file-input') as HTMLInputElement;
        if (fileInput) fileInput.value = '';
        // Refresh list
        fetchDocuments();
      } else {
        alert(`Upload failed: ${result.error}`);
      }
    } catch (error) {
      console.error('Upload error:', error);
      alert('Upload failed. Check console for details.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (sourceFile: string) => {
    if (!confirm(`Delete document "${sourceFile}" and all its chunks?`)) {
      return;
    }

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/documents/${encodeURIComponent(sourceFile)}`,
        { method: 'DELETE' }
      );

      const result = await response.json();

      if (result.success) {
        alert(result.message);
        fetchDocuments();
      } else {
        alert(`Delete failed: ${result.error}`);
      }
    } catch (error) {
      console.error('Delete error:', error);
      alert('Delete failed. Check console for details.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-purple-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <h1 className="text-3xl font-bold text-gray-800">📚 Knowledge Base Management</h1>
          <p className="text-gray-600 mt-2">
            Upload HR policy documents to the vector database for AI-powered Q&A
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upload Form */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <h2 className="text-xl font-semibold mb-4 text-gray-800">📤 Upload Document</h2>

            <form onSubmit={handleUpload} className="space-y-4">
              {/* File Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Document File *
                </label>
                <input
                  id="file-input"
                  type="file"
                  onChange={handleFileChange}
                  accept=".pdf,.txt,.md,.docx"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">
                  Supported: PDF, TXT, Markdown, DOCX (Max 10MB)
                </p>
              </div>

              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Document Title *
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g., Leave Policy 2024"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Category *
                </label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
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

              {/* Subcategory */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Subcategory (Optional)
                </label>
                <input
                  type="text"
                  value={formData.subcategory}
                  onChange={(e) => setFormData({ ...formData, subcategory: e.target.value })}
                  placeholder="e.g., Paid Time Off"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="w-full bg-indigo-600 text-white py-3 rounded-lg hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition font-medium"
              >
                {uploading ? '⏳ Uploading & Processing...' : '📤 Upload Document'}
              </button>
            </form>

            {/* Upload Info */}
            <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <h3 className="font-semibold text-blue-900 mb-2">ℹ️ How it works:</h3>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>• Document is parsed and chunked into 1000-character pieces</li>
                <li>• Each chunk is converted to vector embeddings using OpenAI</li>
                <li>• Stored in PostgreSQL with pgvector for semantic search</li>
                <li>• AI can now answer questions using this document!</li>
              </ul>
            </div>
          </div>

          {/* Documents List */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-800">📋 Uploaded Documents</h2>
              <button
                onClick={fetchDocuments}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition text-sm"
              >
                🔄 Refresh
              </button>
            </div>

            {loading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
                <p className="text-gray-600 mt-4">Loading documents...</p>
              </div>
            ) : documents.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <svg
                  className="w-16 h-16 mx-auto mb-4 text-gray-300"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                <p>No documents uploaded yet</p>
                <p className="text-sm mt-2">Upload your first HR policy document to get started!</p>
              </div>
            ) : (
              <div className="space-y-4 max-h-[600px] overflow-y-auto">
                {documents.map((doc) => (
                  <div
                    key={doc.sourceFile}
                    className="border border-gray-200 rounded-lg p-4 hover:border-indigo-300 transition"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h3 className="font-semibold text-gray-800">{doc.title}</h3>
                        <p className="text-sm text-gray-600 mt-1">📁 {doc.sourceFile}</p>
                        <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                          <span className="bg-indigo-100 text-indigo-800 px-2 py-1 rounded">
                            {doc.category}
                          </span>
                          {doc.subcategory && (
                            <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded">
                              {doc.subcategory}
                            </span>
                          )}
                          <span>📦 {doc.chunks.length} chunks</span>
                        </div>
                        <p className="text-xs text-gray-400 mt-2">
                          Uploaded: {new Date(doc.uploadedAt).toLocaleString()}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDelete(doc.sourceFile)}
                        className="ml-4 p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Delete document"
                      >
                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                          <path
                            fillRule="evenodd"
                            d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Usage Instructions */}
        <div className="mt-6 bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold mb-4 text-gray-800">🚀 How to Use</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-lg">
              <h3 className="font-semibold text-indigo-900 mb-2">1️⃣ Upload Documents</h3>
              <p className="text-sm text-indigo-800">
                Upload your HR policy PDFs, benefits guides, or any text documents you want the AI to reference.
              </p>
            </div>
            <div className="p-4 bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg">
              <h3 className="font-semibold text-purple-900 mb-2">2️⃣ Automatic Processing</h3>
              <p className="text-sm text-purple-800">
                Documents are automatically chunked and converted to vector embeddings for semantic search.
              </p>
            </div>
            <div className="p-4 bg-gradient-to-br from-green-50 to-teal-50 rounded-lg">
              <h3 className="font-semibold text-green-900 mb-2">3️⃣ Ask Questions</h3>
              <p className="text-sm text-green-800">
                Go to the orientation page and ask questions. The AI will automatically search across all documents!
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
