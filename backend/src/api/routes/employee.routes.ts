import { Router } from 'express';
import { employeeRepository } from '../../data/repositories/EmployeeRepository';

const router = Router();

/**
 * GET /api/employees
 * Get all employees (or pending orientation if query param set)
 */
router.get('/', async (req, res) => {
  try {
    const { pending } = req.query;

    // For now, just get pending orientation employees
    // TODO: Add findAll method if needed
    const employees = await employeeRepository.findPendingOrientation();

    res.json({
      success: true,
      data: employees,
    });
  } catch (error: any) {
    console.error('Fetch employees error:', error);
    res.status(500).json({
      error: 'Failed to fetch employees',
      message: error.message,
    });
  }
});

/**
 * GET /api/employees/:id
 * Get employee by ID
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const employee = await employeeRepository.findById(id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json({
      success: true,
      data: employee,
    });
  } catch (error: any) {
    console.error('Fetch employee error:', error);
    res.status(500).json({
      error: 'Failed to fetch employee',
      message: error.message,
    });
  }
});

/**
 * POST /api/employees
 * Create a new employee
 */
router.post('/', async (req, res) => {
  try {
    const employee = await employeeRepository.create(req.body);

    res.json({
      success: true,
      data: employee,
    });
  } catch (error: any) {
    console.error('Create employee error:', error);
    res.status(500).json({
      error: 'Failed to create employee',
      message: error.message,
    });
  }
});

/**
 * PUT /api/employees/:id/status
 * Update employee status
 */
router.put('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    await employeeRepository.updateStatus(id, status);

    res.json({
      success: true,
      message: 'Status updated successfully',
    });
  } catch (error: any) {
    console.error('Update status error:', error);
    res.status(500).json({
      error: 'Failed to update status',
      message: error.message,
    });
  }
});

export default router;
