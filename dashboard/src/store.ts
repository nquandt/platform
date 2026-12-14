/**
 * The deployments that the products registered. SQLite (bun:sqlite), on the Azure Files share in the POC, as in
 * Agent Plane. The dashboard has one replica, so one writer.
 */
import { Database } from "bun:sqlite";
import type { Registration } from "../status/platform-status.ts";

export interface Deployment extends Registration {
  id: number;
  /** When the dashboard got it (ISO 8601). */
  registeredAt: string;
  /** Who registered it: the Entra app ID of the deploy app, or "dev:<name>". */
  registeredBy: string;
}

export class Store {
  private db: Database;

  constructor(path = ":memory:", journal: "wal" | "delete" = "wal") {
    this.db = new Database(path, { create: true });
    // An SMB share has no shared memory for WAL: the POC uses "delete".
    this.db.exec(`PRAGMA journal_mode = ${journal}; PRAGMA busy_timeout = 5000;`);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS deployments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product TEXT NOT NULL,
        version TEXT NOT NULL,
        body TEXT NOT NULL,
        registered_at TEXT NOT NULL,
        registered_by TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS deployments_product ON deployments (product, id DESC);
    `);
  }

  add(registration: Registration, registeredBy: string, now = new Date()): Deployment {
    const registeredAt = now.toISOString();
    const row = this.db
      .query<{ id: number }, [string, string, string, string, string]>(
        "INSERT INTO deployments (product, version, body, registered_at, registered_by) VALUES (?, ?, ?, ?, ?) RETURNING id",
      )
      .get(registration.product, registration.version, JSON.stringify(registration), registeredAt, registeredBy)!;
    return { ...registration, id: row.id, registeredAt, registeredBy };
  }

  /** The newest deployment of each product, by product name. */
  latest(): Deployment[] {
    return this.db
      .query<Row, []>(
        `SELECT d.* FROM deployments d
         JOIN (SELECT product, MAX(id) AS id FROM deployments GROUP BY product) m ON d.id = m.id
         ORDER BY d.product`,
      )
      .all()
      .map(toDeployment);
  }

  history(product: string, limit = 50): Deployment[] {
    return this.db
      .query<Row, [string, number]>("SELECT * FROM deployments WHERE product = ? ORDER BY id DESC LIMIT ?")
      .all(product, limit)
      .map(toDeployment);
  }

  /** The newest deployments of all products, for the timeline. */
  recent(limit = 30): Deployment[] {
    return this.db
      .query<Row, [number]>("SELECT * FROM deployments ORDER BY id DESC LIMIT ?")
      .all(limit)
      .map(toDeployment);
  }

  close(): void {
    this.db.close();
  }
}

interface Row {
  id: number;
  body: string;
  registered_at: string;
  registered_by: string;
}

function toDeployment(row: Row): Deployment {
  return {
    ...(JSON.parse(row.body) as Registration),
    id: row.id,
    registeredAt: row.registered_at,
    registeredBy: row.registered_by,
  };
}
