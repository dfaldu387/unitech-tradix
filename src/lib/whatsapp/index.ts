/**
 * Unitech Tradex — WhatsApp inquiry builder.
 *
 * Pure, dependency-free and isomorphic: the same function builds the link on
 * the server (so a Server Action can log the lead first) and in the browser
 * (so the tap-to-open feels instant). No phone number is ever hard-coded — the
 * caller passes the number the owner saved in /admin/settings.
 */

import type { InquiryItem, Unit } from '@/lib/types';

export interface BuyerInfo {
  name?: string | null;
  company?: string | null;
  phone?: string | null;
  city?: string | null;
  note?: string | null;
}

export interface WhatsAppOptions {
  /** Owner-editable opening line. Falls back to the standard greeting. */
  greeting?: string;
  /** Absolute origin used to build product links, e.g. https://unitechtradex.com */
  siteUrl?: string;
  companyName?: string;
}

const DEFAULT_GREETING = 'Hello Unitech Tradex,';
const MAX_MESSAGE_CHARS = 1800; // comfortably inside what wa.me will carry

/**
 * Normalises an Indian-or-international number to the digits-only form wa.me
 * expects. Accepts "+91 90000 00001", "090000-00001", "919000000001".
 * A bare 10-digit number is assumed Indian and gets the 91 country code.
 */
export function normalisePhone(raw: string | null | undefined): string {
  if (!raw) return '';
  let digits = String(raw).replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  // Strip a domestic trunk "0" that slipped in before the country code.
  if (digits.length === 11 && digits.startsWith('0')) digits = `91${digits.slice(1)}`;
  return digits;
}

export function isValidWhatsAppNumber(raw: string | null | undefined): boolean {
  const d = normalisePhone(raw);
  return d.length >= 10 && d.length <= 15;
}

/** "3.15 mm × 450 mm" / "0.8 mm" / "5 kg spool" — whichever parts exist. */
export function formatSize(item: {
  diameter_mm?: number | null;
  length_mm?: number | null;
  packaging?: string | null;
}): string | null {
  const parts: string[] = [];
  if (item.diameter_mm) parts.push(`${item.diameter_mm} mm`);
  if (item.length_mm) parts.push(`${item.length_mm} mm`);
  const dims = parts.join(' x ');
  if (dims && item.packaging) return `${dims} (${item.packaging})`;
  return dims || item.packaging || null;
}

export function formatQuantity(qty: number, unit: Unit): string {
  const n = Number.isFinite(qty) && qty > 0 ? qty : 1;
  return `${n} ${unit}`;
}

function productUrl(slug: string, siteUrl?: string): string {
  const base = (siteUrl || '').replace(/\/+$/, '');
  return base ? `${base}/products/${slug}` : `/products/${slug}`;
}

/* -------------------------------------------------------------------------- */
/* Message composition                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Builds the plain-text body. Exported separately so the admin can preview the
 * exact message, and so tests can assert on it without parsing a URL.
 */
export function buildInquiryMessage(
  items: InquiryItem[],
  buyer: BuyerInfo = {},
  options: WhatsAppOptions = {},
): string {
  const greeting = (options.greeting || DEFAULT_GREETING).trim();
  const lines: string[] = [greeting, ''];

  const list = items ?? [];

  if (list.length === 0) {
    lines.push('I would like to enquire about your welding consumables range.');
  } else if (list.length === 1) {
    const it = list[0]!;
    lines.push('I would like to enquire about this product:');
    lines.push('');
    lines.push(`*${it.product_name}*`);
    if (it.category) lines.push(`Category: ${it.category}`);
    if (it.grade) lines.push(`Grade / Spec: ${it.grade}`);
    if (it.size) lines.push(`Size: ${it.size}`);
    lines.push(`Quantity: ${formatQuantity(it.quantity, it.unit)}`);
    lines.push(`Link: ${productUrl(it.slug, options.siteUrl)}`);
  } else {
    lines.push(`I would like to enquire about these ${list.length} items:`);
    lines.push('');
    list.forEach((it, i) => {
      lines.push(`${i + 1}. *${it.product_name}*`);
      const meta: string[] = [];
      if (it.grade) meta.push(it.grade);
      if (it.size) meta.push(it.size);
      if (meta.length) lines.push(`   ${meta.join(' | ')}`);
      lines.push(`   Qty: ${formatQuantity(it.quantity, it.unit)}`);
      lines.push(`   ${productUrl(it.slug, options.siteUrl)}`);
      if (i < list.length - 1) lines.push('');
    });
  }

  const buyerLines: string[] = [];
  if (buyer.name?.trim()) buyerLines.push(`Name: ${buyer.name.trim()}`);
  if (buyer.company?.trim()) buyerLines.push(`Company: ${buyer.company.trim()}`);
  if (buyer.city?.trim()) buyerLines.push(`City: ${buyer.city.trim()}`);
  if (buyer.phone?.trim()) buyerLines.push(`Phone: ${buyer.phone.trim()}`);
  if (buyerLines.length) {
    lines.push('', 'My details:', ...buyerLines);
  }

  if (buyer.note?.trim()) {
    lines.push('', `Note: ${buyer.note.trim()}`);
  }

  lines.push(
    '',
    'Please share your best price, current stock availability and GST invoice details.',
    '',
    'Thank you.',
  );

  let message = lines.join('\n');
  if (message.length > MAX_MESSAGE_CHARS) {
    message = `${message.slice(0, MAX_MESSAGE_CHARS - 60).trimEnd()}\n\n…(list truncated — full RFQ follows)`;
  }
  return message;
}

/* -------------------------------------------------------------------------- */
/* The public utility                                                         */
/* -------------------------------------------------------------------------- */

/**
 * `getWhatsAppInquiryUrl(phone, items, buyerInfo)` — the single entry point used
 * by every "Inquire on WhatsApp" surface in the app.
 *
 * Returns a `https://wa.me/<number>?text=<encoded>` deep link. Returns an empty
 * string when the number is unusable, so callers can disable the button rather
 * than send the buyer to a broken page.
 */
export function getWhatsAppInquiryUrl(
  phone: string,
  items: InquiryItem[],
  buyerInfo: BuyerInfo = {},
  options: WhatsAppOptions = {},
): string {
  const number = normalisePhone(phone);
  if (!isValidWhatsAppNumber(number)) return '';
  const text = buildInquiryMessage(items, buyerInfo, options);
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/** Convenience wrapper for a single SKU. */
export function getSingleProductInquiryUrl(
  phone: string,
  item: InquiryItem,
  buyerInfo: BuyerInfo = {},
  options: WhatsAppOptions = {},
): string {
  return getWhatsAppInquiryUrl(phone, [item], buyerInfo, options);
}

/** Generic "talk to us" link used by the floating button and the hero CTA. */
export function getGeneralInquiryUrl(
  phone: string,
  greeting?: string,
  companyName = 'Unitech Tradex',
): string {
  const number = normalisePhone(phone);
  if (!isValidWhatsAppNumber(number)) return '';
  const text =
    greeting?.trim() ||
    `Hello ${companyName}, I would like to know more about your welding electrodes, MIG/TIG wire and consumables range.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/** Pretty display form: +91 94267 37352 */
export function formatPhoneForDisplay(raw: string | null | undefined): string {
  const d = normalisePhone(raw);
  if (!d) return '';
  if (d.startsWith('91') && d.length === 12) {
    return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  }
  return `+${d}`;
}
