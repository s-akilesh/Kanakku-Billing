import type { DocType, PaperSize, SimpleConfig } from '@kanakku/shared';

/**
 * Easy mode: build a Handlebars template + CSS from the owner's choices.
 * User-typed text (title, notes, footer) is never pasted into the template source;
 * it reaches the page through the data ({{custom.footer}} etc.), so it is always escaped.
 */
export function simpleTemplate(doc: DocType, cfg: SimpleConfig, paper: PaperSize): { html: string; css: string } {
  const s = cfg.show;
  const thermal = paper === 'thermal80';
  const L = (k: string) => `{{labels.${k}}}`;
  const when = (on: boolean, html: string) => (on ? html : '');

  const header = `
<header class="hd">
  <div class="shop">
    ${when(s.logo, '{{#if shop.logo}}<img class="logo" src="{{shop.logo}}" alt="">{{/if}}')}
    <div>
      <div class="shop-name">{{shop.name}}</div>
      ${when(s.address, '{{#if shop.address}}<div class="muted pre">{{shop.address}}</div>{{/if}}')}
      ${when(s.phone || s.gstin, `<div class="muted">${when(s.phone, '{{#if shop.phone}}<span>{{shop.phone}}</span>{{/if}}')}${when(s.gstin, '{{#if shop.gstin}}<span class="gst">GSTIN {{shop.gstin}}</span>{{/if}}')}</div>`)}
    </div>
  </div>
  <div class="doc-meta">
    <div class="doc-title">{{doc.title}}</div>
    <div>{{doc.no_label}}: <b>{{doc.no}}</b></div>
    <div>${L('date')}: <b>{{date doc.date}}</b></div>
    ${when(s.due_date, `{{#if doc.due_date}}<div>${L('due')}: <b>{{date doc.due_date}}</b></div>{{/if}}`)}
  </div>
</header>
{{#if custom.header_note}}<div class="note pre">{{custom.header_note}}</div>{{/if}}`;

  const party = `
<section class="party">
  <div>
    <div class="lbl">{{party.label}}</div>
    <div class="pname">{{party.name}}</div>
    <div class="muted">${when(s.party_place, '{{party.place}}')}${when(s.party_phone, '{{#if party.phone}}<span class="ph">{{party.phone}}</span>{{/if}}')}</div>
  </div>
  ${when(s.load, `{{#if load}}<div class="right"><div class="lbl">${L('loadNo')}</div><div><b>{{load.no}}</b></div>{{#if load.vehicle}}<div class="muted">${L('vehicle')}: {{load.vehicle}}</div>{{/if}}</div>{{/if}}`)}
</section>`;

  const qty = `{{num qty}}${when(s.unit, ' {{unit}}')}`;
  const items = thermal
    ? `<div class="titems">{{#each items}}<div class="ti"><div class="ti-name">{{name}}</div><div class="ti-row"><span>${qty} × {{money rate}}</span><b>{{money amount}}</b></div></div>{{/each}}</div>`
    : `<table class="items"><thead><tr>${when(s.item_no, '<th class="n">#</th>')}<th>${L('item')}</th><th class="r">${L('qty')}</th><th class="r">${L('rate')}</th><th class="r">${L('amount')}</th></tr></thead>
<tbody>{{#each items}}<tr>${when(s.item_no, '<td class="n">{{n}}</td>')}<td>{{name}}</td><td class="r">${qty}</td><td class="r">{{money rate}}</td><td class="r">{{money amount}}</td></tr>{{/each}}</tbody></table>`;

  const totals = `
<table class="totals">
  <tr><td>{{labels.subtotal}}</td><td class="r">{{money subtotal}}</td></tr>
  {{#each adjustments}}<tr><td>{{label}}</td><td class="r">{{sign}} {{money amount}}</td></tr>{{/each}}
  <tr class="grand"><td>{{labels.grand}}</td><td class="r">{{money total}}</td></tr>
  ${when(s.paid_balance, '{{#if paid}}<tr><td>{{labels.paidLabel}}</td><td class="r">{{money paid}}</td></tr><tr class="bal"><td>{{labels.balanceLabel}}</td><td class="r">{{money balance}}</td></tr>{{/if}}')}
</table>`;
  const words = (expr: string) => when(s.words, `<div class="words"><div class="lbl">${L('inWords')}</div>{{words ${expr}}}</div>`);

  const body = doc === 'receipt'
    ? `
<div class="rc-amount"><div class="lbl">${L('amount')}</div><div class="big">{{money receipt.amount}}</div></div>
<table class="kv">
  {{#if receipt.purpose}}<tr><td>${L('forWhat')}</td><td>{{receipt.purpose}}</td></tr>{{/if}}
  {{#if receipt.against}}<tr><td>${L('against')}</td><td>{{receipt.against}}</td></tr>{{/if}}
  <tr><td>${L('mode')}</td><td>{{receipt.mode}}</td></tr>
</table>
${words('receipt.amount')}`
    : `${items}
<div class="bottom">${words('total')}${totals}</div>`;

  const notes = when(s.notes, `{{#if notes}}<div class="notes"><span class="lbl">${L('notes')}</span> {{notes}}</div>{{/if}}`);
  const footer = `
<footer class="ft">
  ${s.footer ? '<div class="muted pre">{{custom.footer}}</div>' : '<div></div>'}
  ${when(s.signature, `<div class="sign"><div class="line"></div>${L('signature')}</div>`)}
</footer>`;

  const html = `${header}\n${party}\n${body}\n${notes}\n${footer}\n`;
  return { html: html.replace(/\n\s*\n/g, '\n').trim() + '\n', css: simpleCss(cfg, paper) };
}

function simpleCss(cfg: SimpleConfig, paper: PaperSize) {
  const thermal = paper === 'thermal80';
  const base = thermal ? { small: 11, normal: 12, large: 13 } : paper === 'A5' ? { small: 11, normal: 12.5, large: 14 } : { small: 12, normal: 14, large: 16 };
  const accent = /^#[0-9a-f]{6}$/i.test(cfg.accent) ? cfg.accent : '#0f6b4f';
  const common = `
:root { --accent: ${accent}; --fs: ${base[cfg.font]}px; }
.page { font-size: var(--fs); line-height: 1.4; }
.hd { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; padding-bottom: 10px; border-bottom: 2px solid var(--accent); }
.shop { display: flex; gap: 12px; align-items: center; }
.logo { height: 56px; max-width: 140px; object-fit: contain; }
.shop-name { font-size: 1.55em; font-weight: 800; color: var(--accent); line-height: 1.2; }
.muted { color: #555; font-size: .9em; }
.gst::before, .ph::before { content: " · "; }
.pre { white-space: pre-line; }
.doc-meta { text-align: right; white-space: nowrap; }
.doc-title { font-size: 1.2em; font-weight: 800; letter-spacing: .06em; color: var(--accent); }
.note { margin: 8px 0; padding: 6px 10px; background: #f5f7f6; border-radius: 6px; }
.party { display: flex; justify-content: space-between; gap: 16px; margin: 14px 0; padding: 10px 12px; background: #f6f8f7; border-radius: 8px; }
.lbl { font-size: .75em; text-transform: uppercase; letter-spacing: .05em; color: #666; font-weight: 700; }
.pname { font-weight: 700; font-size: 1.12em; }
.right { text-align: right; }
table { border-collapse: collapse; width: 100%; }
.items th, .items td { padding: 6px 8px; text-align: left; }
.items th { background: #f1f4f2; font-size: .85em; }
.items td { border-bottom: 1px solid #e3e8e5; }
.r { text-align: right !important; white-space: nowrap; }
.n { width: 28px; color: #666; }
.bottom { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; margin-top: 12px; }
.totals { width: auto; min-width: 240px; margin-left: auto; }
.totals td { padding: 3px 8px; }
.totals .grand td { border-top: 2px solid #111; font-size: 1.2em; font-weight: 800; padding-top: 6px; }
.totals .bal td { font-weight: 700; }
.words { font-style: italic; max-width: 55%; }
.notes { margin-top: 10px; }
.ft { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-top: 48px; }
.sign { text-align: center; font-size: .9em; }
.sign .line { width: 180px; border-top: 1px solid #111; margin-bottom: 4px; }
.rc-amount { margin: 18px 0; padding: 14px; border: 2px solid var(--accent); border-radius: 10px; text-align: center; }
.rc-amount .big { font-size: 2.2em; font-weight: 800; }
.kv td { padding: 6px 8px; border-bottom: 1px solid #e3e8e5; }
.kv td:first-child { color: #666; width: 35%; }
`;
  const layouts: Record<string, string> = {
    classic: `
.hd { border-bottom: 3px double #111; }
.items th, .items td { border: 1px solid #333; }
.items th { background: #eee; }
.party { background: none; border: 1px solid #ccc; }`,
    modern: `
.page { border-top: 8px solid var(--accent); }
.hd { border-bottom: none; padding-top: 12px; }
.items th { background: var(--accent); color: #fff; }
.items tr:nth-child(even) td { background: #f7f9f8; }
.totals .grand td { border-top: 2px solid var(--accent); color: var(--accent); }`,
    compact: `
.page { line-height: 1.3; }
.hd { border-bottom: 1px solid #999; padding-bottom: 6px; }
.party { margin: 8px 0; padding: 6px 8px; }
.items th, .items td { padding: 3px 6px; }
.ft { margin-top: 28px; }`,
  };
  const thermalCss = thermal ? `
.hd, .shop { flex-direction: column; align-items: center; text-align: center; gap: 4px; }
.hd { border-bottom: 1px dashed #000; }
.doc-meta { text-align: center; }
.shop-name { font-size: 1.3em; color: #000; }
.doc-title { color: #000; }
.party { display: block; background: none; border: none; border-bottom: 1px dashed #000; border-radius: 0; padding: 6px 0; margin: 6px 0; }
.right { text-align: left; margin-top: 4px; }
.ti { padding: 4px 0; border-bottom: 1px dotted #999; }
.ti-row { display: flex; justify-content: space-between; gap: 8px; }
.bottom { display: block; }
.totals { width: 100%; min-width: 0; }
.totals td { padding: 2px 0; }
.words { max-width: none; margin-top: 6px; }
.rc-amount { border-width: 1px; padding: 8px; }
.ft { flex-direction: column; align-items: center; text-align: center; margin-top: 14px; }
* { color: #000 !important; }` : '';
  return (common + (layouts[cfg.layout] || '') + thermalCss).trim() + '\n';
}
