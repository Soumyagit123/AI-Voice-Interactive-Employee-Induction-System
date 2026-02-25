'use client';

import React, { useState, useEffect, useRef } from 'react';

interface SlideViewerProps {
  slideUrl: string | null;
  mediaType: string;
  title: string;
  sectionNumber: number;
  totalSections: number;
}

/**
 * Slide Viewer Component
 * Displays the current orientation section slide with support for multiple media types
 * Supported types: image, video, pdf, ppt
 *
 * IMPORTANT: Slides ONLY change when the backend sends a section_changed event.
 * The slide stays on the current section until Pari explicitly advances.
 */
export function SlideViewer({
  slideUrl,
  mediaType,
  title,
  sectionNumber,
  totalSections,
}: SlideViewerProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  // Track the previous section to detect actual changes
  const prevSectionRef = useRef<number>(sectionNumber);
  const prevSlideUrlRef = useRef<string | null>(slideUrl);

  // Reset loading/error state ONLY when section actually changes
  useEffect(() => {
    if (sectionNumber !== prevSectionRef.current || slideUrl !== prevSlideUrlRef.current) {
      console.log(`📺 Slide changed: Section ${prevSectionRef.current} → ${sectionNumber}`);
      setIsLoading(true);
      setHasError(false);
      prevSectionRef.current = sectionNumber;
      prevSlideUrlRef.current = slideUrl;
    }
  }, [sectionNumber, slideUrl]);

  // Generate a placeholder gradient based on section number
  const getPlaceholderGradient = () => {
    const gradients = [
      'from-blue-500 to-cyan-500',
      'from-purple-500 to-pink-500',
      'from-green-500 to-teal-500',
      'from-orange-500 to-red-500',
      'from-indigo-500 to-purple-500',
    ];
    return gradients[(sectionNumber - 1) % gradients.length];
  };

  // Get icon for section based on title or media type
  const getSectionIcon = () => {
    const icons: Record<string, React.ReactElement> = {
      'Company Overview': (
        <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ),
      'Workplace Policies': (
        <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
      'Leave Policies': (
        <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      'Benefits & Compensation': (
        <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      'Resources & Support': (
        <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ),
    };

    // Media type icons
    const mediaIcons: Record<string, React.ReactElement> = {
      video: (
        <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      ),
      pdf: (
        <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
        </svg>
      ),
      ppt: (
        <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" />
        </svg>
      ),
    };

    return icons[title] || mediaIcons[mediaType] || (
      <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    );
  };

  // Render placeholder when no media URL
  const renderPlaceholder = () => (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-8">
      <div className="opacity-80 mb-4">{getSectionIcon()}</div>
      <h2 className="text-2xl font-bold text-center mb-2">{title}</h2>
      <p className="text-sm opacity-75 text-center">
        Listen as Pari guides you through this section
      </p>
    </div>
  );

  // Render media content based on type
  const renderMedia = () => {
    if (!slideUrl || hasError) {
      return renderPlaceholder();
    }

    switch (mediaType) {
      case 'image':
        return (
          <>
            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
              </div>
            )}
            <img
              src={slideUrl}
              alt={title}
              className={`w-full h-full object-contain transition-opacity ${isLoading ? 'opacity-0' : 'opacity-100'}`}
              onLoad={() => setIsLoading(false)}
              onError={() => {
                setIsLoading(false);
                setHasError(true);
              }}
            />
          </>
        );

      case 'video':
        return (
          <video
            src={slideUrl}
            className="w-full h-full object-contain"
            controls
            autoPlay
            muted
            playsInline
            onLoadedData={() => setIsLoading(false)}
            onError={() => {
              setIsLoading(false);
              setHasError(true);
            }}
          >
            Your browser does not support the video tag.
          </video>
        );

      case 'pdf':
        return (
          <div className="w-full h-full flex flex-col">
            <iframe
              src={`${slideUrl}#toolbar=0&navpanes=0`}
              className="w-full h-full border-0"
              title={title}
              onLoad={() => setIsLoading(false)}
              onError={() => {
                setIsLoading(false);
                setHasError(true);
              }}
            />
            <div className="absolute bottom-4 right-4">
              <a
                href={slideUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-white text-sm flex items-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                Open PDF
              </a>
            </div>
          </div>
        );

      case 'ppt':
      case 'ppt_embed':
        // For PowerPoint files, use Microsoft Office Online viewer for public files
        // or embed if it's already an embed URL
        const isEmbedUrl = slideUrl.includes('embed') || slideUrl.includes('office.com');
        const embedUrl = isEmbedUrl
          ? slideUrl
          : `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(slideUrl)}`;

        return (
          <div className="w-full h-full flex flex-col">
            <iframe
              src={embedUrl}
              className="w-full h-full border-0"
              title={title}
              allowFullScreen
              onLoad={() => setIsLoading(false)}
              onError={() => {
                setIsLoading(false);
                setHasError(true);
              }}
            />
            <div className="absolute bottom-4 right-4">
              <a
                href={slideUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-white text-sm flex items-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                Open Presentation
              </a>
            </div>
          </div>
        );

      default:
        // For unknown types, try to render as image first
        return (
          <>
            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
              </div>
            )}
            <img
              src={slideUrl}
              alt={title}
              className={`w-full h-full object-contain transition-opacity ${isLoading ? 'opacity-0' : 'opacity-100'}`}
              onLoad={() => setIsLoading(false)}
              onError={() => {
                setIsLoading(false);
                setHasError(true);
              }}
            />
          </>
        );
    }
  };

  // Show intro/welcome screen when no section is loaded yet (sectionNumber === 0)
  if (sectionNumber === 0) {
    return (
      <div className="w-full h-full flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2 bg-gray-100 rounded-t-lg">
          <span className="text-sm text-gray-500">Welcome</span>
          <div className="flex gap-1">
            {[...Array(totalSections)].map((_, i) => (
              <div key={i} className="w-2 h-2 rounded-full bg-gray-300" />
            ))}
          </div>
        </div>

        {/* Welcome content */}
        <div className="flex-1 relative rounded-b-lg overflow-hidden bg-gradient-to-br from-purple-600 via-purple-700 to-indigo-800">
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-8">
            {/* Pari Icon */}
            <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center mb-6">
              <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
            <h2 className="text-3xl font-bold text-center mb-3">Welcome!</h2>
            <p className="text-lg opacity-90 text-center mb-2">HR Orientation Session</p>
            <p className="text-sm opacity-75 text-center max-w-md">
              Pari is introducing herself and will guide you through the orientation shortly...
            </p>
            {/* Animated dots */}
            <div className="flex gap-1 mt-6">
              <div className="w-2 h-2 rounded-full bg-white/60 animate-bounce" style={{ animationDelay: '0ms' }}></div>
              <div className="w-2 h-2 rounded-full bg-white/60 animate-bounce" style={{ animationDelay: '150ms' }}></div>
              <div className="w-2 h-2 rounded-full bg-white/60 animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
          </div>

          {/* Decorative elements */}
          <div className="absolute top-4 right-4 opacity-20">
            <svg className="w-24 h-24" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="40" fill="none" stroke="white" strokeWidth="2" />
              <circle cx="50" cy="50" r="30" fill="none" stroke="white" strokeWidth="2" />
              <circle cx="50" cy="50" r="20" fill="none" stroke="white" strokeWidth="2" />
            </svg>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col">
      {/* Section indicator */}
      <div className="flex items-center justify-between px-4 py-2 bg-gray-100 rounded-t-lg">
        <span className="text-sm text-gray-500">
          Section {sectionNumber} of {totalSections}
        </span>
        <div className="flex items-center gap-3">
          {/* Media type badge */}
          {slideUrl && (
            <span className="px-2 py-0.5 text-xs bg-purple-100 text-purple-700 rounded-full uppercase">
              {mediaType}
            </span>
          )}
          {/* Progress dots */}
          <div className="flex gap-1">
            {[...Array(totalSections)].map((_, i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full transition-colors ${
                  i < sectionNumber ? 'bg-purple-500' : 'bg-gray-300'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Slide content */}
      <div
        className={`flex-1 relative rounded-b-lg overflow-hidden bg-gradient-to-br ${getPlaceholderGradient()}`}
      >
        {renderMedia()}

        {/* Decorative elements (only show for placeholder) */}
        {(!slideUrl || hasError) && (
          <div className="absolute top-4 right-4 opacity-20">
            <svg className="w-24 h-24" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="40" fill="none" stroke="white" strokeWidth="2" />
              <circle cx="50" cy="50" r="30" fill="none" stroke="white" strokeWidth="2" />
              <circle cx="50" cy="50" r="20" fill="none" stroke="white" strokeWidth="2" />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
