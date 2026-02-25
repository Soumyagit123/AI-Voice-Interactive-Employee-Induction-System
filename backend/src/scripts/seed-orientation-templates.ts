/**
 * Seed Script for Orientation Templates
 *
 * This script populates the database with sample orientation templates
 * Run with: npx ts-node src/scripts/seed-orientation-templates.ts
 * Or add to package.json: "seed:orientation": "ts-node src/scripts/seed-orientation-templates.ts"
 */

import { getPrismaClient } from '../core/database/prisma-client';
import seedData from '../data/seed-templates.json';

interface SectionData {
  section_order: number;
  title: string;
  media_type: string;
  media_url: string | null;
  spoken_text: string;
}

interface TemplateData {
  name: string;
  description: string;
  department: string | null;
  role_type: string | null;
  is_default: boolean;
  is_active: boolean;
  sections: SectionData[];
}

async function seedOrientationTemplates() {
  const prisma = getPrismaClient();

  console.log('🌱 Starting orientation template seeding...\n');

  try {
    // Check if templates already exist
    const existingCount = await prisma.orientation_templates.count();

    if (existingCount > 0) {
      console.log(`⚠️  Found ${existingCount} existing templates.`);
      console.log('   To re-seed, first delete existing templates or use --force flag.\n');

      // Check for --force flag
      if (!process.argv.includes('--force')) {
        console.log('   Run with --force to delete existing and re-seed.');
        console.log('   Example: npx ts-node src/scripts/seed-orientation-templates.ts --force\n');
        return;
      }

      console.log('   --force flag detected. Deleting existing templates...\n');

      // Delete existing sections first (due to foreign key)
      await prisma.orientation_template_sections.deleteMany({});
      await prisma.orientation_templates.deleteMany({});

      console.log('   ✅ Existing templates deleted.\n');
    }

    const templates = seedData.templates as TemplateData[];

    for (const templateData of templates) {
      console.log(`📋 Creating template: ${templateData.name}`);

      // Create template
      const template = await prisma.orientation_templates.create({
        data: {
          name: templateData.name,
          description: templateData.description,
          department: templateData.department,
          role_type: templateData.role_type,
          is_default: templateData.is_default,
          is_active: templateData.is_active,
        },
      });

      console.log(`   ✅ Template created with ID: ${template.id}`);

      // Create sections
      for (const sectionData of templateData.sections) {
        await prisma.orientation_template_sections.create({
          data: {
            template_id: template.id,
            section_order: sectionData.section_order,
            title: sectionData.title,
            media_type: sectionData.media_type,
            media_url: sectionData.media_url,
            spoken_text: sectionData.spoken_text,
            is_active: true,
          },
        });
        console.log(`      📄 Section ${sectionData.section_order}: ${sectionData.title}`);
      }

      console.log(`   ✅ ${templateData.sections.length} sections created\n`);
    }

    // Summary
    const totalTemplates = await prisma.orientation_templates.count();
    const totalSections = await prisma.orientation_template_sections.count();

    console.log('═══════════════════════════════════════════');
    console.log('🎉 Seeding completed successfully!');
    console.log('═══════════════════════════════════════════');
    console.log(`   Templates created: ${totalTemplates}`);
    console.log(`   Sections created:  ${totalSections}`);
    console.log('═══════════════════════════════════════════\n');

    console.log('📌 Next steps:');
    console.log('   1. Go to http://localhost:3001/admin/orientation to view templates');
    console.log('   2. Upload media files in Media Library');
    console.log('   3. Edit templates to add media URLs to sections');
    console.log('   4. Test with Pari at http://localhost:3001/pari\n');

  } catch (error) {
    console.error('❌ Error seeding templates:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the seed function
seedOrientationTemplates()
  .then(() => {
    console.log('✅ Seed script completed.');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Seed script failed:', error);
    process.exit(1);
  });
