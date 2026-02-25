import { TTSPlugin, TTSOptions, Voice } from '../../../core/plugins/types';
import { BasePlugin } from '../../../core/plugins/BasePlugin';
import OpenAI from 'openai';

/**
 * OpenAI TTS Plugin
 * Provides text-to-speech using OpenAI's TTS API
 */
export default class OpenAITTSPlugin extends BasePlugin implements TTSPlugin {
  public readonly type = 'tts' as const;
  public readonly name = 'openai-tts';
  public readonly version = '1.0.0';
  public readonly description = 'OpenAI Text-to-Speech plugin';
  public readonly author = 'Voice Podcast AI';

  private client: OpenAI | null = null;

  protected async onInitialize(): Promise<void> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is not set');
    }

    this.client = new OpenAI({ apiKey });
    console.log('OpenAI TTS client initialized');
  }

  protected async onDestroy(): Promise<void> {
    this.client = null;
  }

  /**
   * Synthesize text to speech
   */
  async synthesize(text: string, options?: TTSOptions): Promise<Buffer> {
    if (!this.client) {
      throw new Error('OpenAI TTS plugin not initialized');
    }

    const voice = this.mapVoice(options?.voice || 'alloy');
    const model = 'tts-1-hd'; // High-quality model

    try {
      const mp3 = await this.client.audio.speech.create({
        model,
        voice,
        input: text,
        speed: options?.speed || 1.0,
      });

      const buffer = Buffer.from(await mp3.arrayBuffer());
      return buffer;
    } catch (error) {
      console.error('OpenAI TTS error:', error);
      throw new Error(`Failed to synthesize speech: ${error}`);
    }
  }

  /**
   * Get available voices
   */
  async getVoices(): Promise<Voice[]> {
    return [
      {
        id: 'alloy',
        name: 'Alloy',
        language: 'en-US',
        gender: 'neutral',
      },
      {
        id: 'echo',
        name: 'Echo',
        language: 'en-US',
        gender: 'male',
      },
      {
        id: 'fable',
        name: 'Fable',
        language: 'en-US',
        gender: 'male',
      },
      {
        id: 'onyx',
        name: 'Onyx',
        language: 'en-US',
        gender: 'male',
      },
      {
        id: 'nova',
        name: 'Nova',
        language: 'en-US',
        gender: 'female',
      },
      {
        id: 'shimmer',
        name: 'Shimmer',
        language: 'en-US',
        gender: 'female',
      },
    ];
  }

  /**
   * Estimate cost for text-to-speech
   */
  estimateCost(text: string): number {
    // OpenAI TTS-1-HD pricing: $30 per 1M characters
    const charactersCount = text.length;
    const costPer1MChars = 30;
    return (charactersCount / 1_000_000) * costPer1MChars;
  }

  /**
   * Map voice name to OpenAI voice ID
   */
  private mapVoice(voice: string): 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer' {
    const validVoices = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'];
    if (validVoices.includes(voice.toLowerCase())) {
      return voice.toLowerCase() as any;
    }
    return 'alloy'; // Default
  }
}
