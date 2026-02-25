import { Router } from 'express';
import { orientationWorkflow } from '../../core/agents/OrientationWorkflow';
import { sessionRepository } from '../../data/repositories/SessionRepository';
import { sectionRepository } from '../../data/repositories/SectionRepository';
import { orientationAgent } from '../../core/agents/OrientationAgent';

const router = Router();

/**
 * POST /api/orientation/start
 * Start a new orientation session
 */
router.post('/start', async (req, res) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    // Run orientation workflow
    const result = await orientationWorkflow.runOrientation(sessionId);

    res.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error('Orientation start error:', error);
    res.status(500).json({
      error: 'Failed to start orientation',
      message: error.message,
    });
  }
});

/**
 * GET /api/orientation/sections
 * Get all orientation sections
 */
router.get('/sections', async (req, res) => {
  try {
    const sections = await sectionRepository.findAll();

    res.json({
      success: true,
      data: sections,
    });
  } catch (error: any) {
    console.error('Fetch sections error:', error);
    res.status(500).json({
      error: 'Failed to fetch sections',
      message: error.message,
    });
  }
});

/**
 * GET /api/orientation/sections/:number
 * Get specific section
 */
router.get('/sections/:number', async (req, res) => {
  try {
    const sectionNumber = parseInt(req.params.number);
    const section = await sectionRepository.findByNumber(sectionNumber);

    if (!section) {
      return res.status(404).json({ error: 'Section not found' });
    }

    res.json({
      success: true,
      data: section,
    });
  } catch (error: any) {
    console.error('Fetch section error:', error);
    res.status(500).json({
      error: 'Failed to fetch section',
      message: error.message,
    });
  }
});

/**
 * GET /api/orientation/welcome
 * Get welcome message with audio
 */
router.get('/welcome', async (req, res) => {
  try {
    const { text, audioUrl } = await orientationAgent.generateWelcome();

    res.json({
      success: true,
      text,
      audioUrl,
    });
  } catch (error: any) {
    console.error('Welcome generation error:', error);
    res.status(500).json({
      error: 'Failed to generate welcome message',
      message: error.message,
    });
  }
});

/**
 * POST /api/orientation/speak
 * Generate TTS audio for given text (no AI processing, just TTS)
 */
router.post('/speak', async (req, res) => {
  console.log('🔊 ============ /api/orientation/speak ============');
  console.log('🔊 Request body:', JSON.stringify(req.body, null, 2));

  try {
    const { text } = req.body;

    if (!text) {
      return res.status(400).json({ error: 'Text is required' });
    }

    // Generate speech using TTS
    const audioFilename = `speak_${Date.now()}.mp3`;
    const audioUrl = await orientationAgent.generateSpeech(text, audioFilename);

    console.log('🔊 Audio generated:', audioUrl);

    res.json({
      success: true,
      text,
      audioUrl,
    });

  } catch (error: any) {
    console.error('🔊 Speak endpoint error:', error);
    res.status(500).json({
      error: 'Failed to generate speech',
      message: error.message,
    });
  }
});

/**
 * POST /api/orientation/ask
 * Answer questions using RAG (vector store search) with TTS response
 */
router.post('/ask', async (req, res) => {
  console.log('📩 ============ /api/orientation/ask ============');
  console.log('📩 Request body:', JSON.stringify(req.body, null, 2));

  try {
    const { questionText, isVoice, audioBlob } = req.body;

    let finalQuestion = questionText;

    // If voice input, transcribe using OpenAI Whisper
    if (isVoice && audioBlob) {
      console.log('📩 Processing voice input...');
      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

      const audioBuffer = Buffer.from(audioBlob, 'base64');
      const fs = await import('fs/promises');
      const path = await import('path');
      const tempFilePath = path.join(process.cwd(), 'output', `temp_${Date.now()}.webm`);
      await fs.writeFile(tempFilePath, audioBuffer);

      const transcription = await openai.audio.transcriptions.create({
        file: await import('fs').then(fs => fs.createReadStream(tempFilePath)),
        model: 'whisper-1',
      });

      finalQuestion = transcription.text;
      await fs.unlink(tempFilePath);

      console.log(`🎤 Transcribed: "${finalQuestion}"`);
    }

    console.log('📩 Final question:', finalQuestion);
    console.log('📩 Calling orientationAgent.answerQuestion...');

    // Use OrientationAgent to answer with RAG
    const { answer, audioUrl, sources } = await orientationAgent.answerQuestion(finalQuestion);

    console.log('📩 Answer received:', answer?.substring(0, 100) + '...');
    console.log('📩 Sources:', sources);
    console.log('📩 Audio URL:', audioUrl);
    console.log('📩 ============ Response sent ============');

    res.json({
      success: true,
      question: finalQuestion,
      answer,
      audioUrl,
      sources,
    });

  } catch (error: any) {
    console.error('📩 Ask endpoint error:', error);
    res.status(500).json({
      error: 'Failed to process question',
      message: error.message,
    });
  }
});

export default router;
