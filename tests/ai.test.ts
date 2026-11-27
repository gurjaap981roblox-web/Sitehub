/**
 * Automated Test Suite for SiteHub Universal AI Engine & AiService
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { AiService } from '../server/ai/aiService';
import { UniversalEngine } from '../server/ai/universalEngine';

delete process.env.ANTHROPIC_API_KEY;

describe('SiteHub AI Engine & Synthesizer Tests', () => {
  it('should resolve environment keys and client overrides correctly', () => {
    // Browser-supplied keys must be ignored; only the server environment counts.
    const before = process.env.ANTHROPIC_API_KEY;
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test-env';
    const keys = AiService.getResolvedKeys({ ANTHROPIC_API_KEY: 'sk-ant-from-browser' });
    assert.strictEqual(keys.anthropicKey, 'sk-ant-test-env');
    if (before === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = before;
  });

  it('should synthesize full project for SaaS category', () => {
    const site = UniversalEngine.synthesizeFullProject('Build a modern AI SaaS CRM for sales pipelines');
    assert.ok(site);
    assert.strictEqual(site.category, 'saas_crm');
    assert.ok(site.pages.length >= 1);
    const sections = site.pages[0].sections;
    assert.ok(sections.length >= 4);
    assert.ok(sections.some(s => s.type === 'navbar'));
    assert.ok(sections.some(s => s.type === 'hero'));
    assert.ok(sections.some(s => s.type === 'crmPipeline' || s.type === 'features' || s.type === 'dashboardMetrics'));
    assert.ok(site.theme.primaryColor);
  });

  it('should synthesize full project for Hospitality / Hotel Booking', () => {
    const site = UniversalEngine.synthesizeFullProject('Create a luxury beachfront resort hotel booking portal');
    assert.ok(site);
    assert.strictEqual(site.category, 'hotel_hospitality');
    assert.ok(site.pages[0].sections.some(s => s.type === 'hotelBooking' || s.type === 'booking'));
  });

  it('should synthesize full project for E-commerce Boutique', () => {
    const site = UniversalEngine.synthesizeFullProject('Build an artisan coffee and pastry online shop');
    assert.ok(site);
    assert.strictEqual(site.category, 'ecommerce');
    assert.ok(site.pages[0].sections.some(s => s.type === 'store' || s.type === 'pricing'));
  });

  it('should apply surgical patches to an existing site document', () => {
    const original = UniversalEngine.synthesizeFullProject('Minimalist architecture studio');
    const { updatedSite, patches } = UniversalEngine.applySurgicalPatches('Add a testimonials review section and dark mode theme', original);
    assert.ok(updatedSite);
    assert.ok(patches.length > 0);
    assert.strictEqual(updatedSite.theme.isDark, true);
    assert.ok(updatedSite.pages[0].sections.some(s => s.type === 'testimonials'));
  });

  it('should return a Claude-only model catalogue', () => {
    const models = AiService.getModelCatalogue();
    assert.strictEqual(models.length, 2);
    assert.ok(models.every(m => m.provider === 'anthropic'));
    assert.ok(models.some(m => m.id === 'claude-sonnet-5-5' && m.isDefault));
    assert.ok(models.some(m => m.id === 'claude-haiku-5-5'));
  });

  it('should execute chat synthesis and extract structured code blocks', async () => {
    const chatRes = await AiService.chat({
      messages: [{ role: 'user', content: 'Generate a button component in React' }],
      model: 'claude-haiku-5-5',
    });

    // No ANTHROPIC_API_KEY in tests, so the offline demo answer is used.
    assert.strictEqual(chatRes.success, true);
    assert.strictEqual(chatRes.providerUsed, 'offline');
    assert.ok(chatRes.text.length > 0);
    assert.ok(chatRes.codeBlocks.length > 0);
  });

  it('should generate media assets with aspect ratio and semantic mapping', async () => {
    const mediaRes = await AiService.generateMedia({
      prompt: 'Luxury modern architectural beachfront hotel',
      aspectRatio: '16:9',
      style: 'photorealistic',
    });

    assert.strictEqual(mediaRes.success, true);
    assert.ok(mediaRes.imageUrl.startsWith('http'));
    assert.strictEqual(mediaRes.aspectRatio, '16:9');
  });

  it('should validate all pre-generated AI component templates for drag and drop', async () => {
    const { COMPONENT_TEMPLATES } = await import('../src/lib/componentLibrary');
    assert.ok(COMPONENT_TEMPLATES.length >= 8);

    // Verify key components requested: pricing tables, testimonials, and FAQ sections
    const pricingTpl = COMPONENT_TEMPLATES.find(t => t.category === 'pricing');
    assert.ok(pricingTpl, 'Pricing template exists');
    const pricingSec = pricingTpl.createSection();
    assert.strictEqual(pricingSec.type, 'pricing');
    assert.ok(pricingSec.props.plans?.length > 0);

    const testTpl = COMPONENT_TEMPLATES.find(t => t.category === 'social-proof');
    assert.ok(testTpl, 'Testimonials template exists');
    const testSec = testTpl.createSection();
    assert.strictEqual(testSec.type, 'testimonials');
    assert.ok(testSec.props.items?.length > 0);

    const faqTpl = COMPONENT_TEMPLATES.find(t => t.category === 'faq');
    assert.ok(faqTpl, 'FAQ template exists');
    const faqSec = faqTpl.createSection();
    assert.strictEqual(faqSec.type, 'faq');
    assert.ok(faqSec.props.items?.length > 0);

    // Verify all templates produce valid, non-colliding IDs and valid props
    const seenIds = new Set<string>();
    for (const tpl of COMPONENT_TEMPLATES) {
      assert.ok(tpl.name && tpl.category && tpl.iconName);
      const sec = tpl.createSection();
      assert.ok(sec.id);
      assert.ok(!seenIds.has(sec.id), `Duplicate section ID detected: ${sec.id}`);
      seenIds.add(sec.id);
      assert.ok(sec.title);
      assert.ok(sec.props);
    }
  });
});

