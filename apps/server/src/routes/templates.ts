import type { FastifyInstance } from 'fastify';
import { DOC_TYPES, defaultSimpleConfig, templateInput, type PrintTemplate } from '@kanakku/shared';
import { all, bad, get, insert, notFound, run, tx } from '../db';

type Id = { Params: { id: string } };
type Row = Omit<PrintTemplate, 'config'> & { config: string | null };

const parse = (r: Row): PrintTemplate => ({
  ...r,
  config: { ...defaultSimpleConfig(r.doc_type, r.paper), ...(r.config ? JSON.parse(r.config) : {}) },
});
const byId = (id: number) => {
  const r = get<Row>('SELECT * FROM print_templates WHERE id=?', id);
  if (!r) throw notFound();
  return parse(r);
};
const nowSql = () => new Date().toLocaleString('sv-SE');

function fields(body: unknown) {
  const b = templateInput.parse(body);
  const base = defaultSimpleConfig(b.doc_type, b.paper);
  const config = { ...base, ...b.config, show: { ...base.show, ...b.config.show } };
  return { name: b.name!, doc_type: b.doc_type, mode: b.mode, paper: b.paper, config: JSON.stringify(config), html: b.html, css: b.css };
}

export default async function templates(app: FastifyInstance) {
  app.get<{ Querystring: { doc_type?: string } }>('/api/templates', req => {
    const dt = req.query.doc_type;
    if (dt && !(DOC_TYPES as readonly string[]).includes(dt)) throw bad('Unknown document type');
    return all<Row>(`SELECT * FROM print_templates ${dt ? 'WHERE doc_type=?' : ''} ORDER BY doc_type, is_default DESC, name COLLATE NOCASE`, ...(dt ? [dt] : []))
      .map(parse);
  });

  app.get<Id>('/api/templates/:id', req => byId(Number(req.params.id)));

  app.post('/api/templates', req => tx(() => {
    const f = fields(req.body);
    const first = !get('SELECT id FROM print_templates WHERE doc_type=?', f.doc_type);
    return { id: insert('print_templates', { ...f, is_default: first ? 1 : 0 }) };
  }));

  app.put<Id>('/api/templates/:id', req => {
    const cur = byId(Number(req.params.id));
    const f = fields(req.body);
    if (f.doc_type !== cur.doc_type) throw bad('The document type of a template cannot be changed');
    run('UPDATE print_templates SET name=?, mode=?, paper=?, config=?, html=?, css=?, updated_at=? WHERE id=?',
      f.name, f.mode, f.paper, f.config, f.html, f.css, nowSql(), cur.id);
    return { id: cur.id };
  });

  /** Make this the design used when printing this kind of document. */
  app.post<Id>('/api/templates/:id/default', req => tx(() => {
    const t = byId(Number(req.params.id));
    run('UPDATE print_templates SET is_default=0 WHERE doc_type=?', t.doc_type);
    run('UPDATE print_templates SET is_default=1 WHERE id=?', t.id);
    return { id: t.id };
  }));

  app.delete<Id>('/api/templates/:id', req => tx(() => {
    const t = byId(Number(req.params.id));
    const others = all<{ id: number }>('SELECT id FROM print_templates WHERE doc_type=? AND id<>? ORDER BY id', t.doc_type, t.id);
    if (!others.length) throw bad('Keep at least one design for each document type');
    run('DELETE FROM print_templates WHERE id=?', t.id);
    if (t.is_default) run('UPDATE print_templates SET is_default=1 WHERE id=?', others[0].id);
    return { ok: true };
  }));
}

