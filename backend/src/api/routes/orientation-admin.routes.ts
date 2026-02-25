/**
 * Orientation Admin Routes
 * API endpoints for managing orientation templates, sections, and media
 */

import { Router, Request, Response } from 'express';
import multer from 'multer';
import { getPrismaClient } from '../../core/database/prisma-client';
import {
  uploadToStorage,
  deleteFromStorage,
  STORAGE_BUCKETS,
  isAllowedMimeType,
  getMediaTypeFromMime,
  initializeStorageBucket,
} from '../../core/database/supabase-client';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// Configure multer for memory storage (we'll upload to Supabase)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB
  },
  fileFilter: (req, file, cb) => {
    if (isAllowedMimeType(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} is not allowed`));
    }
  },
});

// Initialize storage bucket on startup
initializeStorageBucket().catch(console.error);

// ============================================
// TEMPLATE ROUTES
// ============================================

/**
 * POST /api/admin/orientation/templates/:id/set-default
 * Set a template as the default for Pari voice orientation
 * This will be the template used when users start orientation
 * NOTE: This route MUST be defined before /templates/:id to avoid conflicts
 */
router.post('/templates/:id/set-default', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { id } = req.params;

    // Verify template exists and has sections
    const template = await prisma.orientation_templates.findUnique({
      where: { id },
      include: {
        template_sections: {
          where: { is_active: true },
        },
      },
    });

    if (!template) {
      return res.status(404).json({ success: false, error: 'Template not found' });
    }

    if (template.template_sections.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Template must have at least one active section to be set as default',
      });
    }

    // Remove default from all other templates
    await prisma.orientation_templates.updateMany({
      where: { is_default: true },
      data: { is_default: false },
    });

    // Set this template as default and ensure it's active
    const updatedTemplate = await prisma.orientation_templates.update({
      where: { id },
      data: {
        is_default: true,
        is_active: true,
      },
    });

    console.log(`✅ Set template "${template.name}" as default for Pari orientation`);

    res.json({
      success: true,
      data: updatedTemplate,
      message: `Template "${template.name}" is now active for Pari orientation`,
    });
  } catch (error) {
    console.error('Error setting default template:', error);
    res.status(500).json({ success: false, error: 'Failed to set default template' });
  }
});

/**
 * GET /api/admin/orientation/templates
 * Get all orientation templates
 */
router.get('/templates', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { department, role_type, is_active } = req.query;

    const templates = await prisma.orientation_templates.findMany({
      where: {
        ...(department && { department: department as string }),
        ...(role_type && { role_type: role_type as string }),
        ...(is_active !== undefined && { is_active: is_active === 'true' }),
      },
      include: {
        template_sections: {
          where: { is_active: true },
          orderBy: { section_order: 'asc' },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    res.json({ success: true, data: templates });
  } catch (error) {
    console.error('Error fetching templates:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch templates' });
  }
});

/**
 * GET /api/admin/orientation/templates/:id
 * Get a specific template with all sections
 */
router.get('/templates/:id', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { id } = req.params;

    const template = await prisma.orientation_templates.findUnique({
      where: { id },
      include: {
        template_sections: {
          orderBy: { section_order: 'asc' },
        },
      },
    });

    if (!template) {
      return res.status(404).json({ success: false, error: 'Template not found' });
    }

    res.json({ success: true, data: template });
  } catch (error) {
    console.error('Error fetching template:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch template' });
  }
});

/**
 * POST /api/admin/orientation/templates
 * Create a new orientation template
 */
router.post('/templates', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { name, description, department, role_type, is_default } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, error: 'Template name is required' });
    }

    // If setting as default, unset other defaults for same department/role
    if (is_default) {
      await prisma.orientation_templates.updateMany({
        where: {
          is_default: true,
          department: department || null,
          role_type: role_type || null,
        },
        data: { is_default: false },
      });
    }

    const template = await prisma.orientation_templates.create({
      data: {
        name,
        description,
        department,
        role_type,
        is_default: is_default || false,
      },
    });

    res.status(201).json({ success: true, data: template });
  } catch (error) {
    console.error('Error creating template:', error);
    res.status(500).json({ success: false, error: 'Failed to create template' });
  }
});

/**
 * PUT /api/admin/orientation/templates/:id
 * Update an orientation template
 */
router.put('/templates/:id', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { id } = req.params;
    const { name, description, department, role_type, is_default, is_active } = req.body;

    // If setting as default, unset other defaults
    if (is_default) {
      await prisma.orientation_templates.updateMany({
        where: {
          is_default: true,
          id: { not: id },
          department: department || null,
          role_type: role_type || null,
        },
        data: { is_default: false },
      });
    }

    const template = await prisma.orientation_templates.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(department !== undefined && { department }),
        ...(role_type !== undefined && { role_type }),
        ...(is_default !== undefined && { is_default }),
        ...(is_active !== undefined && { is_active }),
      },
    });

    res.json({ success: true, data: template });
  } catch (error) {
    console.error('Error updating template:', error);
    res.status(500).json({ success: false, error: 'Failed to update template' });
  }
});

/**
 * DELETE /api/admin/orientation/templates/:id
 * Delete an orientation template
 */
router.delete('/templates/:id', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { id } = req.params;

    await prisma.orientation_templates.delete({
      where: { id },
    });

    res.json({ success: true, message: 'Template deleted' });
  } catch (error) {
    console.error('Error deleting template:', error);
    res.status(500).json({ success: false, error: 'Failed to delete template' });
  }
});

// ============================================
// SECTION ROUTES
// ============================================

/**
 * POST /api/admin/orientation/templates/:templateId/sections
 * Add a section to a template
 */
router.post('/templates/:templateId/sections', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { templateId } = req.params;
    const { title, spoken_text, media_type, media_url, media_metadata, duration_seconds } = req.body;

    if (!title || !spoken_text) {
      return res.status(400).json({ success: false, error: 'Title and spoken_text are required' });
    }

    // Get the next section order
    const lastSection = await prisma.orientation_template_sections.findFirst({
      where: { template_id: templateId },
      orderBy: { section_order: 'desc' },
    });
    const nextOrder = (lastSection?.section_order || 0) + 1;

    const section = await prisma.orientation_template_sections.create({
      data: {
        template_id: templateId,
        section_order: nextOrder,
        title,
        spoken_text,
        media_type: media_type || 'image',
        media_url,
        media_metadata,
        duration_seconds,
      },
    });

    res.status(201).json({ success: true, data: section });
  } catch (error) {
    console.error('Error creating section:', error);
    res.status(500).json({ success: false, error: 'Failed to create section' });
  }
});

/**
 * PUT /api/admin/orientation/sections/:id
 * Update a section
 */
router.put('/sections/:id', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { id } = req.params;
    const { title, spoken_text, media_type, media_url, media_metadata, duration_seconds, section_order, is_active } = req.body;

    const section = await prisma.orientation_template_sections.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(spoken_text && { spoken_text }),
        ...(media_type && { media_type }),
        ...(media_url !== undefined && { media_url }),
        ...(media_metadata !== undefined && { media_metadata }),
        ...(duration_seconds !== undefined && { duration_seconds }),
        ...(section_order !== undefined && { section_order }),
        ...(is_active !== undefined && { is_active }),
      },
    });

    res.json({ success: true, data: section });
  } catch (error) {
    console.error('Error updating section:', error);
    res.status(500).json({ success: false, error: 'Failed to update section' });
  }
});

/**
 * DELETE /api/admin/orientation/sections/:id
 * Delete a section
 */
router.delete('/sections/:id', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { id } = req.params;

    // Get section to find template and order
    const section = await prisma.orientation_template_sections.findUnique({
      where: { id },
    });

    if (!section) {
      return res.status(404).json({ success: false, error: 'Section not found' });
    }

    // Delete the section
    await prisma.orientation_template_sections.delete({
      where: { id },
    });

    // Reorder remaining sections
    await prisma.orientation_template_sections.updateMany({
      where: {
        template_id: section.template_id,
        section_order: { gt: section.section_order },
      },
      data: {
        section_order: { decrement: 1 },
      },
    });

    res.json({ success: true, message: 'Section deleted' });
  } catch (error) {
    console.error('Error deleting section:', error);
    res.status(500).json({ success: false, error: 'Failed to delete section' });
  }
});

/**
 * PUT /api/admin/orientation/templates/:templateId/sections/reorder
 * Reorder sections in a template
 */
router.put('/templates/:templateId/sections/reorder', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { templateId } = req.params;
    const { section_ids } = req.body; // Array of section IDs in new order

    if (!Array.isArray(section_ids)) {
      return res.status(400).json({ success: false, error: 'section_ids must be an array' });
    }

    // Update each section's order
    const updates = section_ids.map((sectionId: string, index: number) =>
      prisma.orientation_template_sections.update({
        where: { id: sectionId },
        data: { section_order: index + 1 },
      })
    );

    await prisma.$transaction(updates);

    res.json({ success: true, message: 'Sections reordered' });
  } catch (error) {
    console.error('Error reordering sections:', error);
    res.status(500).json({ success: false, error: 'Failed to reorder sections' });
  }
});

// ============================================
// MEDIA UPLOAD ROUTES
// ============================================

/**
 * POST /api/admin/orientation/media/upload
 * Upload media file to Supabase Storage
 */
router.post('/media/upload', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const file = req.file;
    const { name, description } = req.body;

    if (!file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const mediaType = getMediaTypeFromMime(file.mimetype);
    if (!mediaType) {
      return res.status(400).json({ success: false, error: 'Invalid file type' });
    }

    // Generate unique filename
    const fileExtension = file.originalname.split('.').pop();
    const uniqueFileName = `${uuidv4()}.${fileExtension}`;
    const storagePath = `${mediaType}/${uniqueFileName}`;

    // Upload to Supabase Storage
    const { publicUrl, storagePath: finalPath } = await uploadToStorage(
      STORAGE_BUCKETS.ORIENTATION_MEDIA,
      storagePath,
      file.buffer,
      file.mimetype
    );

    // Save to media library
    const mediaRecord = await prisma.orientation_media_library.create({
      data: {
        name: name || file.originalname,
        description,
        media_type: mediaType,
        file_name: file.originalname,
        file_size: file.size,
        storage_path: finalPath,
        public_url: publicUrl,
        mime_type: file.mimetype,
      },
    });

    res.status(201).json({ success: true, data: mediaRecord });
  } catch (error) {
    console.error('Error uploading media:', error);
    res.status(500).json({ success: false, error: 'Failed to upload media' });
  }
});

/**
 * GET /api/admin/orientation/media
 * Get all media from library
 */
router.get('/media', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { media_type } = req.query;

    const media = await prisma.orientation_media_library.findMany({
      where: {
        ...(media_type && { media_type: media_type as string }),
      },
      orderBy: { created_at: 'desc' },
    });

    res.json({ success: true, data: media });
  } catch (error) {
    console.error('Error fetching media:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch media' });
  }
});

/**
 * DELETE /api/admin/orientation/media/:id
 * Delete media from library and storage
 */
router.delete('/media/:id', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { id } = req.params;

    // Get media record
    const media = await prisma.orientation_media_library.findUnique({
      where: { id },
    });

    if (!media) {
      return res.status(404).json({ success: false, error: 'Media not found' });
    }

    // Delete from Supabase Storage
    await deleteFromStorage(STORAGE_BUCKETS.ORIENTATION_MEDIA, media.storage_path);

    // Delete from database
    await prisma.orientation_media_library.delete({
      where: { id },
    });

    res.json({ success: true, message: 'Media deleted' });
  } catch (error) {
    console.error('Error deleting media:', error);
    res.status(500).json({ success: false, error: 'Failed to delete media' });
  }
});

// ============================================
// PUBLIC API - Get template for orientation
// ============================================

/**
 * GET /api/admin/orientation/templates/active
 * Get active template for a department/role (used by Pari)
 */
router.get('/templates/active', async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient();
    const { department, role_type } = req.query;

    // Try to find specific template, fall back to default
    let template = await prisma.orientation_templates.findFirst({
      where: {
        is_active: true,
        OR: [
          { department: department as string, role_type: role_type as string },
          { department: department as string, role_type: null },
          { is_default: true },
        ],
      },
      include: {
        template_sections: {
          where: { is_active: true },
          orderBy: { section_order: 'asc' },
        },
      },
      orderBy: [
        { department: 'desc' }, // Prefer specific department
        { role_type: 'desc' },  // Then specific role
        { is_default: 'desc' }, // Then default
      ],
    });

    if (!template) {
      return res.status(404).json({ success: false, error: 'No active template found' });
    }

    res.json({ success: true, data: template });
  } catch (error) {
    console.error('Error fetching active template:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch template' });
  }
});

export default router;
