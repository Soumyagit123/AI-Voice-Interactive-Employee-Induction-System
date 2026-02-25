import { STTPlugin, STTOptions } from '../../../core/plugins/types';
import { BasePlugin } from '../../../core/plugins/BasePlugin';
import OpenAI from 'openai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * OpenAI Whisper STT Plugin
 * Provides speech-to-text using OpenAI's Whisper API
 */
export default class OpenAIWhisperPlugin extends BasePlugin implements STTPlugin {
  public readonly type = 'stt' as const;
  public readonly name = 'openai-whisper';
  public readonly version = '1.0.0';
  public readonly description = 'OpenAI Whisper Speech-to-Text plugin';
  public readonly author = 'Voice Podcast AI';

  private client: OpenAI | null = null;

  protected async onInitialize(): Promise<void> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is not set');
    }

    this.client = new OpenAI({ apiKey });
    console.log('OpenAI Whisper client initialized');
  }

  protected async onDestroy(): Promise<void> {
    this.client = null;
  }

  /**
   * Transcribe audio to text
   */
  async transcribe(audioBuffer: Buffer, options?: STTOptions): Promise<string> {
    if (!this.client) {
      throw new Error('OpenAI Whisper plugin not initialized');
    }

    // Save buffer to temp file (Whisper API requires file)
    const tempFilePath = path.join(process.cwd(), 'temp', `audio_${Date.now()}.webm`);
    fs.writeFileSync(tempFilePath, audioBuffer);

    try {
      const transcription = await this.client.audio.transcriptions.create({
        file: fs.createReadStream(tempFilePath),
        model: options?.model || 'whisper-1',
        language: options?.language || 'en',
      });

      // Clean up temp file
      fs.unlinkSync(tempFilePath);

      return transcription.text;
    } catch (error) {
      // Clean up on error
      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }
      console.error('OpenAI Whisper error:', error);
      throw new Error(`Failed to transcribe audio: ${error}`);
    }
  }

  /**
   * Get supported languages
   */
  getSupportedLanguages(): string[] {
    return [
      'en', 'zh', 'de', 'es', 'ru', 'ko', 'fr', 'ja', 'pt', 'tr',
      'pl', 'ca', 'nl', 'ar', 'sv', 'it', 'id', 'hi', 'fi', 'vi',
      'he', 'uk', 'el', 'ms', 'cs', 'ro', 'da', 'hu', 'ta', 'no',
      // ... 99+ languages supported
    ];
  }

  /**
   * Estimate cost for speech-to-text
   */
  estimateCost(durationSeconds: number): number {
    // OpenAI Whisper pricing: $0.006 per minute
    const minutes = durationSeconds / 60;
    return minutes * 0.006;
  }
}
