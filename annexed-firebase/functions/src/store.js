'use strict';
// تخزين الملفات الخاصة: حاوية Cloud Storage خاصة (لا وصول عام، صلاحيات IAM للخادم فقط).
// LocalStore للتشغيل المحلي والاختبار بالسلوك نفسه، بما فيه رقم الإصدار (generation) للقفل المتفائل.
const fs = require('fs');
const path = require('path');

class Conflict extends Error { constructor() { super('conflict'); this.code = 'CONFLICT'; } }

class LocalStore {
  constructor(dir) { this.dir = dir; fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); }
  p(n) { const x = path.join(this.dir, n); fs.mkdirSync(path.dirname(x), { recursive: true }); return x; }
  async generation(n) { try { return JSON.parse(fs.readFileSync(this.p(n) + '.gen', 'utf8')).g; } catch (e) { return null; } }
  async read(n) { const g = await this.generation(n); if (g == null) return null; return { buf: fs.readFileSync(this.p(n)), generation: g }; }
  async write(n, buf, ifGeneration) {
    const g = await this.generation(n);
    if ((g ?? null) !== (ifGeneration ?? null)) throw new Conflict();
    fs.writeFileSync(this.p(n), buf, { mode: 0o600 });
    const ng = String(Date.now()) + Math.random().toString().slice(2, 6);
    fs.writeFileSync(this.p(n) + '.gen', JSON.stringify({ g: ng }));
    return ng;
  }
  async put(n, buf) { fs.writeFileSync(this.p(n), buf, { mode: 0o600 }); }
  async get(n) { try { return fs.readFileSync(this.p(n)); } catch (e) { return null; } }
  async list(prefix) { const d = this.p(prefix + '.x'); return fs.readdirSync(path.dirname(d)).filter((f) => !f.endsWith('.gen') && f !== '.x'); }
}

class GcsStore {
  constructor(bucketName) {
    const { initializeApp, getApps } = require('firebase-admin/app');
    const { getStorage } = require('firebase-admin/storage');
    if (!getApps().length) initializeApp();
    this.bucket = getStorage().bucket(bucketName);
  }
  async generation(n) {
    try { const [m] = await this.bucket.file(n).getMetadata(); return String(m.generation); } catch (e) { if (e.code === 404) return null; throw e; }
  }
  async read(n) {
    const f = this.bucket.file(n);
    try { const [m] = await f.getMetadata(); const [buf] = await f.download({ validation: false }); return { buf, generation: String(m.generation) }; } catch (e) { if (e.code === 404) return null; throw e; }
  }
  async write(n, buf, ifGeneration) {
    const f = this.bucket.file(n);
    try {
      await f.save(buf, { resumable: false, contentType: 'application/octet-stream', preconditionOpts: { ifGenerationMatch: ifGeneration == null ? 0 : Number(ifGeneration) } });
    } catch (e) { if (e.code === 412) throw new Conflict(); throw e; }
    const [m] = await f.getMetadata(); return String(m.generation);
  }
  async put(n, buf, contentType) { await this.bucket.file(n).save(buf, { resumable: false, contentType: contentType || 'application/octet-stream' }); }
  async get(n) { try { const [b] = await this.bucket.file(n).download(); return b; } catch (e) { if (e.code === 404) return null; throw e; } }
  async list(prefix) { const [files] = await this.bucket.getFiles({ prefix }); return files.map((f) => f.name.slice(prefix.length)).filter((x) => x && !x.includes('/')); }
}

module.exports = { LocalStore, GcsStore, Conflict };
