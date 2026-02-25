import { Router } from 'express';
import { sessionRepository } from '../../data/repositories/SessionRepository';
import { employeeRepository } from '../../data/repositories/EmployeeRepository';
import { progressRepository } from '../../data/repositories/ProgressRepository';

const router = Router();

/**
 * GET /api/sessions
 * Get all orientation sessions
 */
router.get('/', async (req, res) => {
  try {
    const sessions = await sessionRepository.findAll();

    res.json({
      success: true,
      data: sessions,
    });
  } catch (error: any) {
    console.error('Fetch sessions error:', error);
    res.status(500).json({
      error: 'Failed to fetch sessions',
      message: error.message,
    });
  }
});

/**
 * POST /api/sessions
 * Create a new orientation session
 */
router.post('/', async (req, res) => {
  try {
    const { session_date, session_time, created_by } = req.body;

    const session = await sessionRepository.create({
      session_date: new Date(session_date),
      session_time,
      created_by,
      status: 'scheduled',
    });

    res.json({
      success: true,
      data: session,
    });
  } catch (error: any) {
    console.error('Create session error:', error);
    res.status(500).json({
      error: 'Failed to create session',
      message: error.message,
    });
  }
});

/**
 * GET /api/sessions/:id
 * Get session details
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const session = await sessionRepository.findById(id);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    res.json({
      success: true,
      data: session,
    });
  } catch (error: any) {
    console.error('Fetch session error:', error);
    res.status(500).json({
      error: 'Failed to fetch session',
      message: error.message,
    });
  }
});

/**
 * POST /api/sessions/:id/participants
 * Add participant to session
 */
router.post('/:id/participants', async (req, res) => {
  try {
    const { id } = req.params;
    const { employee_id } = req.body;

    const participant = await sessionRepository.addParticipant(id, employee_id);

    // Create progress record
    await progressRepository.create({
      session_id: id,
      employee_id,
      status: 'not_started',
    });

    res.json({
      success: true,
      data: participant,
    });
  } catch (error: any) {
    console.error('Add participant error:', error);
    res.status(500).json({
      error: 'Failed to add participant',
      message: error.message,
    });
  }
});

/**
 * GET /api/sessions/:id/participants
 * Get session participants
 */
router.get('/:id/participants', async (req, res) => {
  try {
    const { id } = req.params;
    const participants = await sessionRepository.getParticipants(id);

    res.json({
      success: true,
      data: participants,
    });
  } catch (error: any) {
    console.error('Fetch participants error:', error);
    res.status(500).json({
      error: 'Failed to fetch participants',
      message: error.message,
    });
  }
});

/**
 * GET /api/sessions/:id/progress
 * Get all progress for session
 */
router.get('/:id/progress', async (req, res) => {
  try {
    const { id } = req.params;
    const progress = await progressRepository.findBySession(id);

    res.json({
      success: true,
      data: progress,
    });
  } catch (error: any) {
    console.error('Fetch progress error:', error);
    res.status(500).json({
      error: 'Failed to fetch progress',
      message: error.message,
    });
  }
});

export default router;
