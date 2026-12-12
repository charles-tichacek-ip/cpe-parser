import type { FastifyInstance } from 'fastify';
import { db, query, queryOne } from '../lib/db.js';
import { sendCertificate } from '../lib/certificate.js';

export async function recordsRoutes(app: FastifyInstance) {

  // GET /records — all accepted records with designations
  app.get('/records', async (_request, reply) => {
    const records = await query(
      `SELECT r.*,
        COALESCE(
          json_agg(json_build_object(
            'designation', d.designation,
            'category', d.category,
            'hours_claimed', d.hours_claimed
          )) FILTER (WHERE d.id IS NOT NULL),
          '[]'
        ) AS designations
       FROM cpe_records r
       LEFT JOIN cpe_designations d ON d.cpe_record_id = r.id
       GROUP BY r.id
       ORDER BY r.completion_date DESC NULLS LAST`
    );
    return reply.send(records);
  });

  // POST /records — add a record manually (no certificate), with per-designation hours.
  app.post<{ Body: any }>('/records', async (request, reply) => {
    const b = (request.body ?? {}) as Record<string, any>;
    const DESIGS = ['CIA', 'CISA', 'CPA', 'CITP', 'BABL'];

    const provider = String(b.provider ?? '').trim();
    const courseTitle = String(b.course_title ?? '').trim();
    if (!courseTitle) return reply.code(400).send({ error: 'Title is required' });
    if (!provider) return reply.code(400).send({ error: 'Provider / sponsor is required' });

    const date = b.completion_date ? String(b.completion_date) : null;
    if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return reply.code(400).send({ error: 'Completion date must be YYYY-MM-DD' });
    }

    const rows: { designation: string; category: string | null; hours: number }[] = [];
    for (const d of Array.isArray(b.designations) ? b.designations : []) {
      const designation = String(d?.designation ?? '');
      const hours = Number(d?.hours);
      if (!DESIGS.includes(designation)) return reply.code(400).send({ error: `Unknown designation: ${designation}` });
      if (!Number.isFinite(hours) || hours < 0 || hours > 1000) {
        return reply.code(400).send({ error: `Invalid hours for ${designation}` });
      }
      if (rows.some(r => r.designation === designation)) continue;
      rows.push({ designation, category: d?.category ? String(d.category) : null, hours });
    }
    if (rows.length === 0) return reply.code(400).send({ error: 'Pick at least one designation' });

    // The record's headline hours are the lowest across designations (the figure that's safe for all of them).
    const creditHours = Math.min(...rows.map(r => r.hours));

    // Record + designation rows succeed or fail together.
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const { rows: [record] } = await client.query(
        `INSERT INTO cpe_records
          (provider, course_title, completion_date, credit_hours, delivery_method,
           is_verifiable, is_ethics, notes, raw_input)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         RETURNING id`,
        [
          provider, courseTitle, date, creditHours, b.delivery_method ? String(b.delivery_method) : null,
          b.is_verifiable ?? true, b.is_ethics ?? false, b.notes ? String(b.notes) : null,
          'manual entry',
        ]
      );
      for (const r of rows) {
        await client.query(
          `INSERT INTO cpe_designations (cpe_record_id, designation, category, hours_claimed)
           VALUES ($1,$2,$3,$4)`,
          [record.id, r.designation, r.category, r.hours]
        );
      }
      await client.query('COMMIT');
      return reply.code(201).send({ id: record.id });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  });

  // GET /records/summary — compliance summary by designation + year
  app.get('/records/summary', async (_request, reply) => {
    const currentYear = new Date().getFullYear();

    const rows = await query(
      `SELECT
        d.designation,
        EXTRACT(YEAR FROM r.completion_date)::int AS year,
        COUNT(*)::int AS course_count,
        SUM(d.hours_claimed)::numeric AS total_hours,
        SUM(CASE WHEN r.is_verifiable THEN d.hours_claimed ELSE 0 END)::numeric AS verifiable_hours
       FROM cpe_designations d
       JOIN cpe_records r ON r.id = d.cpe_record_id
       WHERE r.completion_date IS NOT NULL
       GROUP BY d.designation, year
       ORDER BY designation, year DESC`
    );

    // Compliance targets
    const targets: Record<string, { annual: number; verifiable?: number }> = {
      CIA:  { annual: 40 },
      CISA: { annual: 20 },
      CPA:  { annual: 20, verifiable: 10 },
      CITP: { annual: 20 },
      BABL: { annual: 20 },
    };

    // Build compliance flags for current year
    const summary = rows.map(row => {
      const target = targets[row.designation];
      const isCurrentYear = row.year === currentYear;
      return {
        ...row,
        target_hours: target?.annual ?? null,
        target_verifiable: target?.verifiable ?? null,
        on_track: isCurrentYear && target
          ? Number(row.total_hours) >= target.annual &&
            (!target.verifiable || Number(row.verifiable_hours) >= target.verifiable)
          : null,
      };
    });

    // CISA 3-year cycles based on actual ISACA renewal schedule
    // Cycles: ...2022-2025 (COVID extension), 2026-2028, 2029-2031...
    const cisaCycles = [
      { start: 2022, end: 2025 },
      { start: 2026, end: 2028 },
      { start: 2029, end: 2031 },
      { start: 2032, end: 2034 },
    ];
    const currentCycle = cisaCycles.find(c => currentYear >= c.start && currentYear <= c.end)
      ?? { start: 2026, end: 2028 };
    const currentCycleStart = currentCycle.start;
    const cisaCycle = await query(
      `SELECT
         SUM(d.hours_claimed)::numeric AS cycle_hours,
         COUNT(DISTINCT r.id)::int AS course_count
       FROM cpe_designations d
       JOIN cpe_records r ON r.id = d.cpe_record_id
       WHERE d.designation = 'CISA'
         AND r.completion_date IS NOT NULL
         AND EXTRACT(YEAR FROM r.completion_date) BETWEEN $1 AND $2`,
      [currentCycleStart, currentCycle.end]
    );

    return reply.send({
      rows: summary,
      cisa_cycle: {
        start: currentCycleStart,
        end: currentCycle.end,
        hours: Number(cisaCycle[0]?.cycle_hours ?? 0),
        target: 120,
      },
    });
  });

  // GET /records/:id — single record with designations
  app.get<{ Params: { id: string } }>('/records/:id', async (request, reply) => {
    const record = await queryOne(
      `SELECT r.*,
        COALESCE(
          json_agg(json_build_object(
            'id', d.id,
            'designation', d.designation,
            'category', d.category,
            'hours_claimed', d.hours_claimed
          )) FILTER (WHERE d.id IS NOT NULL),
          '[]'
        ) AS designations
       FROM cpe_records r
       LEFT JOIN cpe_designations d ON d.cpe_record_id = r.id
       WHERE r.id = $1
       GROUP BY r.id`,
      [request.params.id]
    );
    if (!record) return reply.code(404).send({ error: 'Not found' });
    return reply.send(record);
  });

  // PATCH /records/:id — update a record
  app.patch<{ Params: { id: string }; Body: any }>(
    '/records/:id',
    async (request, reply) => {
      const fields = request.body as Record<string, any>;
      const allowed = ['provider','course_title','completion_date','credit_hours',
                       'delivery_method','is_verifiable','notes'];
      const updates = Object.entries(fields).filter(([k]) => allowed.includes(k));
      if (!updates.length) return reply.code(400).send({ error: 'No valid fields to update' });

      const setClauses = updates.map(([k], i) => `${k} = $${i + 2}`).join(', ');
      const values = [request.params.id, ...updates.map(([, v]) => v)];

      await query(`UPDATE cpe_records SET ${setClauses} WHERE id = $1`, values);
      return reply.send({ updated: true });
    }
  );

  // GET /certificate/:id — the certificate PDF, streamed through the API
  app.get<{ Params: { id: string } }>('/certificate/:id', async (request, reply) => {
    const record = await queryOne<{ certificate_url: string }>(
      'SELECT certificate_url FROM cpe_records WHERE id = $1',
      [request.params.id]
    );
    if (!record?.certificate_url) return reply.code(404).send({ error: 'Not found' });
    return sendCertificate(reply, record.certificate_url);
  });
}
