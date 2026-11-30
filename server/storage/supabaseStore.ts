/**
 * Published-site data store: form submissions, bookings, orders, and published pages.
 * Order of preference: Neon Postgres (DATABASE_URL) → Supabase (legacy) → in-memory.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { ensureDatabaseReady, getPostgresPool } from './postgres.js';

/** Returns the Neon pool once tables exist, else null. */
async function neon() {
  const pool = getPostgresPool();
  if (!pool) return null;
  return (await ensureDatabaseReady()) ? pool : null;
}

export interface FormSubmissionRecord {
  id: string;
  siteId?: string;
  name?: string;
  email?: string;
  message?: string;
  data: Record<string, any>;
  createdAt: string;
}

export interface BookingRecord {
  id: string;
  siteId?: string;
  date: string;
  time: string;
  guests: string;
  name: string;
  email: string;
  status: 'confirmed' | 'pending' | 'cancelled';
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  siteId?: string;
  items: any[];
  total: number;
  customerName?: string;
  customerEmail?: string;
  status: 'paid' | 'pending';
  createdAt: string;
}

export interface DeploymentRecord {
  id: string;
  siteId: string;
  slug: string;
  url: string;
  htmlContent: string;
  siteDocument: any;
  publishedAt: string;
}

export class SupabaseStore {
  private static instance: SupabaseStore;
  private client: SupabaseClient | null = null;
  public isConnected: boolean = false;

  // In-memory fallback if Supabase keys are not yet provided in Render env
  private memoryStore = {
    sessions: new Map<string, any>(),
    githubConnections: new Map<string, any>(),
    secrets: new Map<string, any>(),
    sites: new Map<string, any>(),
    submissions: [] as FormSubmissionRecord[],
    bookings: [] as BookingRecord[],
    orders: [] as OrderRecord[],
    deployments: new Map<string, DeploymentRecord>(),
  };

  private constructor() {
    const supabaseUrl =
      process.env.SUPABASE_URL?.trim() ||
      'https://omtpzesyovduuubkosxz.supabase.co';

    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      process.env.SUPABASE_ANON_KEY?.trim() ||
      process.env.SUPABASE_PUBLISHABLE_KEY?.trim();

    if (supabaseKey && !process.env.DATABASE_URL) {
      try {
        this.client = createClient(supabaseUrl, supabaseKey, {
          auth: { persistSession: false },
        });
        this.isConnected = true;
        console.log(`[Supabase Store] Connected to Supabase at ${supabaseUrl}`);
      } catch (err: any) {
        console.warn(`[Supabase Store] Initialization warning: ${err.message}. Using memory fallback.`);
      }
    } else if (!process.env.DATABASE_URL) {
      console.warn(`[SiteHub Store] No DATABASE_URL (Neon) or Supabase key set; published-site data is kept in memory only.`);
    }
  }

  static getInstance(): SupabaseStore {
    if (!SupabaseStore.instance) {
      SupabaseStore.instance = new SupabaseStore();
    }
    return SupabaseStore.instance;
  }

  // --- Submissions ---
  async saveSubmission(sub: FormSubmissionRecord): Promise<void> {
    this.memoryStore.submissions.push(sub);
    const pg = await neon();
    if (pg) {
      try {
        await pg.query(
          'INSERT INTO sitehub_form_submissions (id, site_id, name, email, message, data, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING',
          [sub.id, sub.siteId ?? null, sub.name ?? null, sub.email ?? null, sub.message ?? null, JSON.stringify(sub.data ?? {}), sub.createdAt]
        );
      } catch (err: any) {
        console.warn('[SiteHub Database] Failed to write form submission:', err.message);
      }
    } else if (this.client) {
      try {
        await this.client.from('form_submissions').insert([
          {
            id: sub.id,
            site_id: sub.siteId,
            name: sub.name,
            email: sub.email,
            message: sub.message,
            data: sub.data,
            created_at: sub.createdAt,
          },
        ]);
      } catch (err) {
        console.warn('[Supabase] Failed to write form submission:', err);
      }
    }
  }

  // --- Bookings ---
  async saveBooking(booking: BookingRecord): Promise<void> {
    this.memoryStore.bookings.push(booking);
    const pg = await neon();
    if (pg) {
      try {
        await pg.query(
          'INSERT INTO sitehub_bookings (id, site_id, booking_date, booking_time, guests, customer_name, customer_email, status, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING',
          [booking.id, booking.siteId ?? null, booking.date, booking.time, booking.guests, booking.name, booking.email, booking.status, booking.createdAt]
        );
      } catch (err: any) {
        console.warn('[SiteHub Database] Failed to write booking:', err.message);
      }
    } else if (this.client) {
      try {
        await this.client.from('bookings').insert([
          {
            id: booking.id,
            site_id: booking.siteId,
            booking_date: booking.date,
            booking_time: booking.time,
            guests: booking.guests,
            customer_name: booking.name,
            customer_email: booking.email,
            status: booking.status,
            created_at: booking.createdAt,
          },
        ]);
      } catch (err) {
        console.warn('[Supabase] Failed to write booking:', err);
      }
    }
  }

  // --- Orders ---
  async saveOrder(order: OrderRecord): Promise<void> {
    this.memoryStore.orders.push(order);
    const pg = await neon();
    if (pg) {
      try {
        await pg.query(
          'INSERT INTO sitehub_orders (id, site_id, items, total, customer_name, customer_email, status, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING',
          [order.id, order.siteId ?? null, JSON.stringify(order.items ?? []), order.total, order.customerName ?? null, order.customerEmail ?? null, order.status, order.createdAt]
        );
      } catch (err: any) {
        console.warn('[SiteHub Database] Failed to write order:', err.message);
      }
    } else if (this.client) {
      try {
        await this.client.from('orders').insert([
          {
            id: order.id,
            site_id: order.siteId,
            items: order.items,
            total: order.total,
            customer_name: order.customerName,
            customer_email: order.customerEmail,
            status: order.status,
            created_at: order.createdAt,
          },
        ]);
      } catch (err) {
        console.warn('[Supabase] Failed to write order:', err);
      }
    }
  }

  // --- Deployments ---
  async saveDeployment(deployment: DeploymentRecord): Promise<void> {
    this.memoryStore.deployments.set(deployment.slug, deployment);
    const pg = await neon();
    if (pg) {
      try {
        await pg.query(
          `INSERT INTO sitehub_published_sites (slug, id, site_id, url, html_content, site_document, published_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (slug) DO UPDATE SET id = EXCLUDED.id, site_id = EXCLUDED.site_id, url = EXCLUDED.url,
             html_content = EXCLUDED.html_content, site_document = EXCLUDED.site_document, published_at = EXCLUDED.published_at`,
          [deployment.slug, deployment.id, deployment.siteId, deployment.url, deployment.htmlContent, JSON.stringify(deployment.siteDocument ?? null), deployment.publishedAt]
        );
      } catch (err: any) {
        console.warn('[SiteHub Database] Failed to write published site:', err.message);
      }
    } else if (this.client) {
      try {
        await this.client.from('deployments').upsert([
          {
            id: deployment.id,
            site_id: deployment.siteId,
            slug: deployment.slug,
            url: deployment.url,
            html_content: deployment.htmlContent,
            site_document: deployment.siteDocument,
            published_at: deployment.publishedAt,
          },
        ]);
      } catch (err) {
        console.warn('[Supabase] Failed to write deployment:', err);
      }
    }
  }

  async getDeployment(slug: string): Promise<DeploymentRecord | null> {
    const pg = await neon();
    if (pg) {
      try {
        const { rows } = await pg.query('SELECT * FROM sitehub_published_sites WHERE slug = $1', [slug]);
        const row = rows[0];
        if (row) {
          return {
            id: row.id,
            siteId: row.site_id,
            slug: row.slug,
            url: row.url,
            htmlContent: row.html_content,
            siteDocument: row.site_document,
            publishedAt: new Date(row.published_at).toISOString(),
          };
        }
      } catch (err: any) {
        console.warn('[SiteHub Database] Failed to read published site:', err.message);
      }
    } else if (this.client) {
      try {
        const { data } = await this.client
          .from('deployments')
          .select('*')
          .eq('slug', slug)
          .single();
        if (data) {
          return {
            id: data.id,
            siteId: data.site_id,
            slug: data.slug,
            url: data.url,
            htmlContent: data.html_content,
            siteDocument: data.site_document,
            publishedAt: data.published_at,
          };
        }
      } catch {
        // Fall back to memory
      }
    }
    return this.memoryStore.deployments.get(slug) || null;
  }
}

export const supabaseStore = SupabaseStore.getInstance();
