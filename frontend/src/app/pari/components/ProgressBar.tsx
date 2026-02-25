'use client';

import React from 'react';

interface ProgressBarProps {
  progress: number; // 0-100
  currentSection: string;
  sectionNumber: number;
  totalSections: number;
}

/**
 * Progress Bar Component
 * Shows orientation completion progress
 */
export function ProgressBar({
  progress,
  currentSection,
  sectionNumber,
  totalSections,
}: ProgressBarProps) {
  return (
    <div className="w-full">
      {/* Progress bar */}
      <div className="relative h-2 bg-gray-200 rounded-full overflow-hidden">
        <div
          className="absolute top-0 left-0 h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-500 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Progress info */}
      <div className="flex items-center justify-between mt-2 text-sm">
        <span className="text-gray-600">
          {progress < 100 ? (
            <>
              <span className="font-medium text-gray-800">{currentSection}</span>
              <span className="mx-1">-</span>
              <span>
                Section {sectionNumber} of {totalSections}
              </span>
            </>
          ) : (
            <span className="font-medium text-green-600">Orientation Complete!</span>
          )}
        </span>
        <span className="font-medium text-purple-600">{progress}%</span>
      </div>

      {/* Section dots */}
      <div className="flex justify-between mt-3 px-1">
        {[...Array(totalSections)].map((_, i) => (
          <div key={i} className="flex flex-col items-center">
            <div
              className={`w-3 h-3 rounded-full transition-all duration-300 ${
                i < sectionNumber
                  ? 'bg-purple-500'
                  : i === sectionNumber - 1
                    ? 'bg-purple-500 ring-4 ring-purple-200'
                    : 'bg-gray-300'
              }`}
            />
            <span className="text-xs text-gray-400 mt-1">{i + 1}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
