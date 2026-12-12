import pg from 'pg';

const { Pool } = pg;

// DATE (OID 1082) as a plain 'YYYY-MM-DD' string, not a JS Date serialized to a UTC timestamp.
pg.types.setTypeParser(1082, (v: string) => v);

export const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

export async function query<T = any>(sql: string, params?: any[]): Promise<T[]> {
  const result = await db.query(sql, params);
  return result.rows;
}

export async function queryOne<T = any>(sql: string, params?: any[]): Promise<T | null> {
  const result = await db.query(sql, params);
  return result.rows[0] ?? null;
}
