import { getPrismaClient } from '../../core/database/prisma-client';
import { Employee } from '../../core/types';

/**
 * Repository for employee database operations using Prisma ORM
 */
export class EmployeeRepository {
  private prisma = getPrismaClient();

  /**
   * Get employee by ID
   */
  async findById(id: string): Promise<Employee | null> {
    try {
      const employee = await this.prisma.employees.findUnique({
        where: { id },
      });
      return employee as Employee | null;
    } catch (error) {
      console.error('Error fetching employee:', error);
      return null;
    }
  }

  /**
   * Get employee by email
   */
  async findByEmail(email: string): Promise<Employee | null> {
    try {
      const employee = await this.prisma.employees.findUnique({
        where: { email },
      });
      return employee as Employee | null;
    } catch (error) {
      console.error('Error fetching employee by email:', error);
      return null;
    }
  }

  /**
   * Get all new employees for a session
   */
  async findNewEmployeesForSession(sessionId: string): Promise<Employee[]> {
    try {
      const participants = await this.prisma.session_participants.findMany({
        where: { session_id: sessionId },
        include: { employee: true },
      });
      return participants.map((p) => p.employee as Employee);
    } catch (error) {
      console.error('Error fetching session employees:', error);
      return [];
    }
  }

  /**
   * Get all employees with pending orientation
   */
  async findPendingOrientation(): Promise<Employee[]> {
    try {
      const employees = await this.prisma.employees.findMany({
        where: { status: 'pending_orientation' },
        orderBy: { hire_date: 'asc' },
      });
      return employees as Employee[];
    } catch (error) {
      console.error('Error fetching pending employees:', error);
      return [];
    }
  }

  /**
   * Create a new employee
   */
  async create(employee: Partial<Employee>): Promise<Employee> {
    const created = await this.prisma.employees.create({
      data: employee as any,
    });
    return created as Employee;
  }

  /**
   * Update employee
   */
  async update(id: string, updates: Partial<Employee>): Promise<Employee> {
    const updated = await this.prisma.employees.update({
      where: { id },
      data: updates as any,
    });
    return updated as Employee;
  }

  /**
   * Update employee status
   */
  async updateStatus(id: string, status: Employee['status']): Promise<void> {
    await this.prisma.employees.update({
      where: { id },
      data: { status },
    });
  }
}

export const employeeRepository = new EmployeeRepository();
