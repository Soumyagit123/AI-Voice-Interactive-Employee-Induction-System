import { Router } from 'express';
import { pluginManager } from '../../core/plugins/PluginManager';

const router = Router();

/**
 * POST /api/stt/transcribe
 * Transcribe audio to text using Whisper
 */
router.post('/transcribe', async (req, res) => {
  try {
    const { audio } = req.body; // base64 encoded audio

    if (!audio) {
      return res.status(400).json({
        success: false,
        error: 'Audio data is required'
      });
    }

    // Convert base64 to buffer
    const audioBuffer = Buffer.from(audio, 'base64');

    // Get STT plugin
    const sttPlugin = pluginManager.getSTTPlugin();

    if (!sttPlugin) {
      return res.status(503).json({
        success: false,
        error: 'STT service not available'
      });
    }

    // Transcribe audio
    const text = await sttPlugin.transcribe(audioBuffer);

    res.json({
      success: true,
      text
    });
  } catch (error: any) {
    console.error('Transcription error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to transcribe audio',
      message: error.message
    });
  }
});

export default router;
