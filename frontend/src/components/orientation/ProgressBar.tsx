'use client';

interface ProgressBarProps {
  currentSection: number;
  totalSections: number;
  questionsAsked?: number;
}

export default function ProgressBar({
  currentSection,
  totalSections,
  questionsAsked = 0,
}: ProgressBarProps) {
  const progress = totalSections > 0 ? (currentSection / totalSections) * 100 : 0;

  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm text-gray-600">
        <span className="font-medium">
          Section {currentSection} of {totalSections}
        </span>
        <span className="font-semibold text-indigo-600">
          {Math.round(progress)}% Complete
        </span>
      </div>

      <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden shadow-inner">
        <div
          className="bg-gradient-to-r from-indigo-500 to-indigo-600 h-3 rounded-full transition-all duration-500 ease-out shadow-sm"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-2 text-gray-500">
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clipRule="evenodd" />
          </svg>
          <span>{questionsAsked} question{questionsAsked !== 1 ? 's' : ''} asked</span>
        </div>

        {progress === 100 && (
          <div className="flex items-center gap-1 text-green-600 font-medium">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            Completed!
          </div>
        )}
      </div>
    </div>
  );
}
