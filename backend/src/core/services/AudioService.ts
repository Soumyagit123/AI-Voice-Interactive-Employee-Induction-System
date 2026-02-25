import ffmpeg from 'fluent-ffmpeg';
import * as fs from 'fs/promises';
import * as path from 'path';

/**
 * Service for audio processing operations
 */
export class AudioService {
  private outputPath: string;
  private tempPath: string;

  constructor() {
    this.outputPath = process.env.AUDIO_STORAGE_PATH || path.join(process.cwd(), 'output');
    this.tempPath = process.env.TEMP_AUDIO_PATH || path.join(process.cwd(), 'temp');
  }

  /**
   * Concatenate multiple audio segments into one file
   */
  async concatenateAudioSegments(segments: string[], outputFilename: string): Promise<string> {
    const outputFile = path.join(this.outputPath, outputFilename);
    const concatFilePath = path.join(this.tempPath, `concat_${Date.now()}.txt`);

    // Create concat list for ffmpeg
    const concatList = segments.map(seg => `file '${seg}'`).join('\n');
    await fs.writeFile(concatFilePath, concatList);

    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(concatFilePath)
        .inputOptions(['-f', 'concat', '-safe', '0'])
        .audioCodec('libmp3lame')
        .audioBitrate('128k')
        .on('end', async () => {
          await fs.unlink(concatFilePath);
          resolve(outputFile);
        })
        .on('error', reject)
        .save(outputFile);
    });
  }

  /**
   * Get duration of audio file in seconds
   */
  async getAudioDuration(filePath: string): Promise<number> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(filePath, (err, metadata) => {
        if (err) reject(err);
        else resolve(metadata.format.duration || 0);
      });
    });
  }

  /**
   * Generate waveform data from audio file
   */
  async generateWaveform(audioPath: string, samplesPerSecond: number = 20): Promise<number[]> {
    // Simplified waveform generation
    // In production, use audiowaveform library
    const duration = await this.getAudioDuration(audioPath);
    const totalSamples = Math.floor(duration * samplesPerSecond);

    // Generate random waveform data (replace with actual waveform extraction)
    return Array(totalSamples).fill(0).map(() => Math.floor(Math.random() * 255));
  }

  /**
   * Add silence between audio segments
   */
  async addSilence(inputFile: string, silenceDuration: number): Promise<string> {
    const outputFile = path.join(this.tempPath, `silence_${Date.now()}.mp3`);

    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(inputFile)
        .audioFilters([`apad=pad_dur=${silenceDuration}`])
        .on('end', () => resolve(outputFile))
        .on('error', reject)
        .save(outputFile);
    });
  }

  /**
   * Save audio buffer to file
   */
  async saveAudioBuffer(buffer: Buffer, filename: string): Promise<string> {
    const filePath = path.join(this.outputPath, filename);
    await fs.writeFile(filePath, buffer);
    return filePath;
  }

  /**
   * Clean up temp files
   */
  async cleanupTempFiles(olderThanMinutes: number = 60): Promise<void> {
    const files = await fs.readdir(this.tempPath);
    const now = Date.now();
    const cutoffTime = now - (olderThanMinutes * 60 * 1000);

    for (const file of files) {
      const filePath = path.join(this.tempPath, file);
      const stats = await fs.stat(filePath);

      if (stats.mtimeMs < cutoffTime) {
        await fs.unlink(filePath);
        console.log(`Cleaned up temp file: ${file}`);
      }
    }
  }
}

export const audioService = new AudioService();
