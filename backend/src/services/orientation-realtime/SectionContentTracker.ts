/**
 * Section Content Tracker
 * Tracks which content points in each section have been spoken by Pari
 * Prevents advancing to next section until all content is covered
 */

export interface ContentPoint {
  id: string;
  text: string;
  spoken: boolean;
  order: number;
}

export interface SectionProgress {
  sectionId: string;
  sectionTitle: string;
  contentPoints: ContentPoint[];
  isComplete: boolean;
  lastSpokenIndex: number;
}

/**
 * Parses section content into trackable points
 * Splits by bullet points, numbered lists, or paragraphs
 */
function parseContentIntoPoints(content: string): string[] {
  // First, try to split by bullet points or numbered lists
  const bulletPattern = /(?:^|\n)\s*(?:[-•*]|\d+[.)]\s*)/;

  if (bulletPattern.test(content)) {
    // Content has bullet points or numbers
    const points = content
      .split(/\n\s*(?:[-•*]|\d+[.)]\s*)/)
      .map(p => p.trim())
      .filter(p => p.length > 10); // Filter out very short fragments

    if (points.length > 1) {
      return points;
    }
  }

  // Split by sentences for paragraph content
  // Keep sentences that are meaningful (> 20 chars)
  const sentences = content
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 20);

  // Group into logical chunks of 2-3 sentences if too many
  if (sentences.length > 6) {
    const chunks: string[] = [];
    for (let i = 0; i < sentences.length; i += 2) {
      const chunk = sentences.slice(i, i + 2).join(' ');
      chunks.push(chunk);
    }
    return chunks;
  }

  return sentences.length > 0 ? sentences : [content];
}

/**
 * Manages content tracking for orientation sessions
 */
export class SectionContentTracker {
  private sessionProgress: Map<string, Map<string, SectionProgress>> = new Map();

  /**
   * Initialize tracking for a new section
   */
  initializeSection(sessionId: string, sectionId: string, sectionTitle: string, content: string): SectionProgress {
    if (!this.sessionProgress.has(sessionId)) {
      this.sessionProgress.set(sessionId, new Map());
    }

    const sessionSections = this.sessionProgress.get(sessionId)!;

    // Parse content into trackable points
    const contentTexts = parseContentIntoPoints(content);
    const contentPoints: ContentPoint[] = contentTexts.map((text, index) => ({
      id: `${sectionId}-point-${index}`,
      text,
      spoken: false,
      order: index,
    }));

    const progress: SectionProgress = {
      sectionId,
      sectionTitle,
      contentPoints,
      isComplete: false,
      lastSpokenIndex: -1,
    };

    sessionSections.set(sectionId, progress);

    console.log(`📊 Initialized section "${sectionTitle}" with ${contentPoints.length} content points to track`);

    return progress;
  }

  /**
   * Mark a content point as spoken
   */
  markPointSpoken(sessionId: string, sectionId: string, pointIndex: number): boolean {
    const progress = this.getSectionProgress(sessionId, sectionId);
    if (!progress) return false;

    if (pointIndex >= 0 && pointIndex < progress.contentPoints.length) {
      progress.contentPoints[pointIndex].spoken = true;
      progress.lastSpokenIndex = Math.max(progress.lastSpokenIndex, pointIndex);

      // Check if all points are spoken
      progress.isComplete = progress.contentPoints.every(p => p.spoken);

      console.log(`✓ Marked point ${pointIndex + 1}/${progress.contentPoints.length} as spoken in "${progress.sectionTitle}"`);

      return true;
    }
    return false;
  }

  /**
   * Mark multiple points as spoken (up to and including index)
   */
  markPointsSpokenUpTo(sessionId: string, sectionId: string, upToIndex: number): void {
    const progress = this.getSectionProgress(sessionId, sectionId);
    if (!progress) return;

    for (let i = 0; i <= upToIndex && i < progress.contentPoints.length; i++) {
      progress.contentPoints[i].spoken = true;
    }
    progress.lastSpokenIndex = Math.max(progress.lastSpokenIndex, upToIndex);
    progress.isComplete = progress.contentPoints.every(p => p.spoken);

    console.log(`✓ Marked points 1-${upToIndex + 1} as spoken in "${progress.sectionTitle}"`);
  }

  /**
   * Mark all points in section as spoken
   */
  markSectionComplete(sessionId: string, sectionId: string): void {
    const progress = this.getSectionProgress(sessionId, sectionId);
    if (!progress) return;

    progress.contentPoints.forEach(p => p.spoken = true);
    progress.isComplete = true;
    progress.lastSpokenIndex = progress.contentPoints.length - 1;

    console.log(`✓ Section "${progress.sectionTitle}" marked fully complete`);
  }

  /**
   * Get remaining unspoken content points
   */
  getUnspokenContent(sessionId: string, sectionId: string): ContentPoint[] {
    const progress = this.getSectionProgress(sessionId, sectionId);
    if (!progress) return [];

    return progress.contentPoints.filter(p => !p.spoken);
  }

  /**
   * Get the next unspoken content point
   */
  getNextUnspokenPoint(sessionId: string, sectionId: string): ContentPoint | null {
    const unspoken = this.getUnspokenContent(sessionId, sectionId);
    return unspoken.length > 0 ? unspoken[0] : null;
  }

  /**
   * Check if section is complete
   */
  isSectionComplete(sessionId: string, sectionId: string): boolean {
    const progress = this.getSectionProgress(sessionId, sectionId);
    return progress?.isComplete ?? false;
  }

  /**
   * Get section progress
   */
  getSectionProgress(sessionId: string, sectionId: string): SectionProgress | null {
    return this.sessionProgress.get(sessionId)?.get(sectionId) ?? null;
  }

  /**
   * Get formatted remaining content for the AI to speak
   */
  getRemainingContentFormatted(sessionId: string, sectionId: string): string {
    const unspoken = this.getUnspokenContent(sessionId, sectionId);

    if (unspoken.length === 0) {
      return '';
    }

    const progress = this.getSectionProgress(sessionId, sectionId);
    const total = progress?.contentPoints.length ?? 0;
    const spoken = total - unspoken.length;

    let formatted = `\n--- REMAINING CONTENT TO SPEAK (${unspoken.length} of ${total} points) ---\n`;
    unspoken.forEach((point, idx) => {
      formatted += `[POINT ${spoken + idx + 1}]: ${point.text}\n`;
    });
    formatted += `--- YOU MUST SPEAK ALL THESE POINTS BEFORE ASKING ABOUT QUESTIONS ---\n`;

    return formatted;
  }

  /**
   * Get completion status summary
   */
  getCompletionStatus(sessionId: string, sectionId: string): string {
    const progress = this.getSectionProgress(sessionId, sectionId);
    if (!progress) return 'Section not initialized';

    const spoken = progress.contentPoints.filter(p => p.spoken).length;
    const total = progress.contentPoints.length;
    const percentage = Math.round((spoken / total) * 100);

    return `${spoken}/${total} points spoken (${percentage}%)`;
  }

  /**
   * Clean up session data
   */
  clearSession(sessionId: string): void {
    this.sessionProgress.delete(sessionId);
    console.log(`🧹 Cleared content tracking for session ${sessionId}`);
  }

  /**
   * Reset for new session
   */
  resetSession(sessionId: string): void {
    this.sessionProgress.set(sessionId, new Map());
  }
}

// Export singleton instance
export const sectionContentTracker = new SectionContentTracker();
