/**
 * Executable checks for the two modules the whole app rests on:
 * lib/whatsapp (message + URL construction) and lib/permissions (RBAC + visibility).
 * Run: node scripts/verify-core.mjs
 */
import assert from 'node:assert/strict';

const wa = await import('../src/lib/whatsapp/index.ts');
const perm = await import('../src/lib/permissions/index.ts');

let pass = 0;
const fails = [];
const t = (name, fn) => {
  try { fn(); pass++; }
  catch (e) { fails.push(`${name}\n    ${e.message.split('\n')[0]}`); }
};

/* ----------------------------- whatsapp ---------------------------------- */
t('normalisePhone adds 91 to a bare 10-digit number', () => {
  assert.equal(wa.normalisePhone('9825012345'), '919825012345');
});
t('normalisePhone strips +, spaces and dashes', () => {
  assert.equal(wa.normalisePhone('+91 98250-12345'), '919825012345');
});
t('normalisePhone strips a domestic trunk 0', () => {
  assert.equal(wa.normalisePhone('09825012345'), '919825012345');
});
t('isValidWhatsAppNumber rejects junk', () => {
  assert.equal(wa.isValidWhatsAppNumber('abc'), false);
  assert.equal(wa.isValidWhatsAppNumber(''), false);
  assert.equal(wa.isValidWhatsAppNumber('919825012345'), true);
});
t('formatSize combines diameter, length and packaging', () => {
  assert.equal(
    wa.formatSize({ diameter_mm: 3.15, length_mm: 450, packaging: '5 kg pouch' }),
    '3.15 mm x 450 mm (5 kg pouch)',
  );
  assert.equal(wa.formatSize({ diameter_mm: 0.8 }), '0.8 mm');
  assert.equal(wa.formatSize({}), null);
});

const item = {
  product_id: 'p1', product_name: 'Unitech LoHy 7018 — 3.15 mm', slug: 'lohy-7018',
  category: 'Welding Electrodes', grade: 'AWS A5.1 E7018-1', size: '3.15 mm x 450 mm',
  quantity: 500, unit: 'kg',
};
const item2 = { ...item, product_id: 'p2', product_name: 'ER308L 1.6 mm', slug: 'er308l', quantity: 50 };

t('single-item message carries greeting, specs, qty and absolute URL', () => {
  const msg = wa.buildInquiryMessage([item], {}, { siteUrl: 'https://unitechtradex.com' });
  assert.match(msg, /^Hello Unitech Tradex,/);
  assert.match(msg, /AWS A5\.1 E7018-1/);
  assert.match(msg, /Quantity: 500 kg/);
  assert.match(msg, /https:\/\/unitechtradex\.com\/products\/lohy-7018/);
  assert.match(msg, /best price, current stock availability and GST invoice details/);
});
t('multi-item message numbers every line', () => {
  const msg = wa.buildInquiryMessage([item, item2], {}, {});
  assert.match(msg, /these 2 items/);
  assert.match(msg, /1\. \*Unitech LoHy 7018/);
  assert.match(msg, /2\. \*ER308L 1\.6 mm/);
});
t('buyer details appear only when supplied', () => {
  assert.ok(!wa.buildInquiryMessage([item], {}, {}).includes('My details'));
  const withBuyer = wa.buildInquiryMessage([item], { name: 'Rajesh', city: 'Rajkot' }, {});
  assert.match(withBuyer, /Name: Rajesh/);
  assert.match(withBuyer, /City: Rajkot/);
  assert.ok(!withBuyer.includes('Company:'));
});
t('getWhatsAppInquiryUrl builds a wa.me link with encoded text', () => {
  // A throwaway number on purpose: this asserts how the URL is built, so it
  // must not break when the business changes its WhatsApp number in settings.
  const url = wa.getWhatsAppInquiryUrl('+91 90000 00001', [item], {}, {});
  assert.ok(url.startsWith('https://wa.me/919000000001?text='));
  assert.ok(!url.includes(' '), 'URL must not contain raw spaces');
  assert.match(decodeURIComponent(url.split('text=')[1]), /Hello Unitech Tradex,/);
});
t('getWhatsAppInquiryUrl returns empty string for an unusable number', () => {
  assert.equal(wa.getWhatsAppInquiryUrl('123', [item], {}, {}), '');
});
t('a very long RFQ is truncated, not dropped', () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ ...item, product_id: `p${i}`, slug: `s${i}` }));
  const msg = wa.buildInquiryMessage(many, {}, { siteUrl: 'https://unitechtradex.com' });
  assert.ok(msg.length <= 1800, `message was ${msg.length} chars`);
  assert.match(msg, /truncated/);
});

/* ---------------------------- permissions -------------------------------- */
t('owner holds every capability', () => {
  for (const c of perm.CAPABILITIES) assert.ok(perm.can('owner', c), `owner missing ${c}`);
});
t('warehouse may update stock but never pricing or users', () => {
  assert.ok(perm.can('warehouse', 'stock.update'));
  assert.equal(perm.can('warehouse', 'price.view'), false);
  assert.equal(perm.can('warehouse', 'price.update'), false);
  assert.equal(perm.can('warehouse', 'user.manage'), false);
  assert.equal(perm.can('warehouse', 'product.delete'), false);
  assert.equal(perm.can('warehouse', 'settings.manage'), false);
});
t('sales may run the catalogue but not roles, settings or audit', () => {
  assert.ok(perm.can('sales', 'product.update'));
  assert.ok(perm.can('sales', 'inquiry.update'));
  assert.equal(perm.can('sales', 'user.manage'), false);
  assert.equal(perm.can('sales', 'settings.manage'), false);
  assert.equal(perm.can('sales', 'audit.view'), false);
  assert.equal(perm.can('sales', 'product.delete'), false);
});
t('guest and a null role see the catalogue only', () => {
  assert.ok(perm.can('guest', 'catalog.view'));
  assert.ok(perm.can(null, 'catalog.view'));
  assert.equal(perm.can(null, 'admin.access'), false);
  assert.equal(perm.can(undefined, 'price.view'), false);
});
t('assertCan throws a PermissionError naming the role', () => {
  assert.throws(
    () => perm.assertCan('warehouse', 'price.update'),
    (e) => e instanceof perm.PermissionError && /Warehouse/.test(e.message),
  );
  assert.doesNotThrow(() => perm.assertCan('owner', 'price.update'));
});

const settings = { show_prices_publicly: true, default_price_visibility: 'range', show_exact_stock: false };
const product = { price: 146, price_min: 138, price_max: 162, price_visibility: null, unit: 'kg' };

t('public visitor sees the range when the default is range', () => {
  const d = perm.resolvePriceDisplay(product, settings, 'guest', null);
  assert.equal(d.mode, 'range');
  assert.ok(d.label.includes('138') && d.label.includes('162'));
  assert.equal(d.isCta, false);
});
t('global switch off forces Request Price', () => {
  const d = perm.resolvePriceDisplay(product, { ...settings, show_prices_publicly: false }, 'guest', null);
  assert.equal(d.label, 'Request Price');
  assert.equal(d.isCta, true);
});
t('category override beats the global switch', () => {
  const d = perm.resolvePriceDisplay(product, settings, 'guest', false);
  assert.equal(d.label, 'Request Price');
});
t('per-SKU override beats the global default', () => {
  const d = perm.resolvePriceDisplay({ ...product, price_visibility: 'request' }, settings, 'guest', null);
  assert.equal(d.label, 'Request Price');
  const exact = perm.resolvePriceDisplay({ ...product, price_visibility: 'exact' }, settings, 'guest', null);
  assert.ok(exact.label.includes('146'));
});
t('range mode falls back to Request Price when no range is stored', () => {
  const d = perm.resolvePriceDisplay(
    { ...product, price_min: null, price_max: null }, settings, 'guest', null,
  );
  assert.equal(d.label, 'Request Price');
});
t('staff with price.view always see the exact figure', () => {
  const d = perm.resolvePriceDisplay(product, { ...settings, show_prices_publicly: false }, 'sales', false);
  assert.equal(d.mode, 'exact');
  assert.ok(d.label.includes('146'));
});

const stock = { stock_status: 'low_stock', stock_qty: 185, unit: 'kg' };
t('exact stock is withheld from the public when the owner says so', () => {
  const d = perm.resolveStockDisplay(stock, { show_exact_stock: false }, 'guest');
  assert.equal(d.qty, null);
  assert.equal(d.label, 'Low Stock');
});
t('exact stock is shown to the public when enabled, and always to staff', () => {
  assert.equal(perm.resolveStockDisplay(stock, { show_exact_stock: true }, 'guest').qty, 185);
  assert.equal(perm.resolveStockDisplay(stock, { show_exact_stock: false }, 'warehouse').qty, 185);
});
t('datasheet gating follows the owner switch', () => {
  assert.equal(perm.canDownloadDatasheet({ require_login_for_datasheet: false }, 'guest'), true);
  assert.equal(perm.canDownloadDatasheet({ require_login_for_datasheet: true }, 'guest'), false);
  assert.equal(perm.canDownloadDatasheet({ require_login_for_datasheet: true }, 'buyer'), true);
});
t('redactProduct strips every price field for a role without price.view', () => {
  const full = { id: 'p1', name: 'X', price: 146, price_min: 138, price_max: 162, price_visibility: 'exact', stock_qty: 10 };
  const r = perm.redactProduct(full, 'warehouse');
  for (const f of ['price', 'price_min', 'price_max', 'price_visibility']) {
    assert.ok(!(f in r), `${f} leaked to warehouse`);
  }
  assert.equal(r.stock_qty, 10, 'non-price fields must survive');
  assert.equal(perm.redactProduct(full, 'owner').price, 146, 'owner keeps pricing');
});
t('editableProductFields matches the role matrix', () => {
  assert.deepEqual(perm.editableProductFields('warehouse'),
    { details: false, pricing: false, stock: true, publishing: false });
  assert.deepEqual(perm.editableProductFields('owner'),
    { details: true, pricing: true, stock: true, publishing: true });
});

/* ------------------------- canonical site origin -------------------------- */

/**
 * A production build must never emit localhost links.
 *
 * NEXT_PUBLIC_SITE_URL is inlined at build time, so a deploy whose build
 * environment lacked it would send every customer a WhatsApp message whose
 * product link points at their own machine — with nothing on the site looking
 * wrong. Loaded in a child process because the value is read once at import.
 */
{
  const { execFileSync } = await import('node:child_process');
  const read = (env) =>
    execFileSync(
      process.execPath,
      ['--input-type=module', '-e',
       "const c = await import('./src/lib/config.ts'); process.stdout.write(c.SITE_URL);"],
      { env: { ...process.env, NEXT_PUBLIC_SITE_URL: '', ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    );

  t('a production build never falls back to localhost', () => {
    const url = read({ NODE_ENV: 'production' });
    assert.ok(!/localhost|127\.0\.0\.1/.test(url), `production SITE_URL is ${url}`);
    assert.ok(url.startsWith('https://'), `production SITE_URL must be https, got ${url}`);
  });

  t('a development build still points at localhost', () => {
    const url = read({ NODE_ENV: 'development' });
    assert.ok(url.startsWith('http://localhost'), `development SITE_URL is ${url}`);
  });

  t('an explicit NEXT_PUBLIC_SITE_URL always wins, trailing slash trimmed', () => {
    const url = read({ NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://example.test/' });
    assert.equal(url, 'https://example.test');
  });
}

/* ------------------------------- report ---------------------------------- */
console.log(`\n  ${pass} passed, ${fails.length} failed\n`);
if (fails.length) {
  for (const f of fails) console.error(`  FAIL  ${f}`);
  process.exit(1);
}
