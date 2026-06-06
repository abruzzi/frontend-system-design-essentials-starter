import session from "express-session";
import { getDb } from "../db.js";

const Store = session.Store;

type SessionRecord = session.SessionData;

export class SqliteSessionStore extends Store {
  private db = getDb();

  get(
    sid: string,
    callback: (err: unknown, session?: SessionRecord | null) => void,
  ) {
    try {
      const row = this.db
        .prepare("SELECT sess, expire FROM sessions WHERE sid = ?")
        .get(sid) as { sess: string; expire: number } | undefined;

      if (!row || row.expire <= Date.now()) {
        if (row) {
          this.destroy(sid, () => undefined);
        }
        return callback(null, null);
      }

      callback(null, JSON.parse(row.sess) as SessionRecord);
    } catch (err) {
      callback(err);
    }
  }

  set(
    sid: string,
    sessionData: SessionRecord,
    callback?: (err?: unknown) => void,
  ) {
    try {
      const maxAgeMs =
        typeof sessionData.cookie?.maxAge === "number"
          ? sessionData.cookie.maxAge
          : 86400000;
      const expire = Date.now() + maxAgeMs;
      const sess = JSON.stringify(sessionData);

      this.db
        .prepare(
          `INSERT INTO sessions (sid, sess, expire) VALUES (?, ?, ?)
           ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expire = excluded.expire`,
        )
        .run(sid, sess, expire);

      callback?.();
    } catch (err) {
      callback?.(err);
    }
  }

  destroy(sid: string, callback?: (err?: unknown) => void) {
    try {
      this.db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
      callback?.();
    } catch (err) {
      callback?.(err);
    }
  }

  touch(
    sid: string,
    sessionData: SessionRecord,
    callback?: (err?: unknown) => void,
  ) {
    this.set(sid, sessionData, callback);
  }
}
