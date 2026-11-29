import { billTotal, formatMoney } from './billing.mjs';

const page = { width: 595, height: 842, margin: 43, lines: 15, scale: 2.5 };
const ink = '#172c27';
const secondaryInk = '#527065';
const typeface = 'Arial, "Nirmala UI", "Noto Sans Devanagari", sans-serif';

function invoicePage(invoice, lines, index, count) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(page.width * page.scale);
  canvas.height = Math.round(page.height * page.scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / page.width, canvas.height / page.height);
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, page.width, page.height);

  function text(value, x, y, { size = 12, bold = false, color = ink, max = 440, align = 'left' } = {}) {
    ctx.fillStyle = color;
    ctx.font = `${bold ? '700' : '400'} ${size}px ${typeface}`;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, max);
  }

  const left = page.margin;
  const right = page.width - left;
  text(invoice.shop, left, 64, { size: 25, bold: true, max: 350 });
  text('INVOICE', right, 63, { size: 15, bold: true, align: 'right' });
  text(`${invoice.number}  ·  ${invoice.date}`, right, 95, { size: 11, color: secondaryInk, align: 'right' });
  text('BILL TO', left, 124, { size: 10, bold: true, color: secondaryInk });
  text(invoice.customer, left, 149, { size: 17, bold: true });

  ctx.fillStyle = '#e7efe7';
  ctx.fillRect(left, 178, right - left, 31);
  text('Item', left + 10, 198, { bold: true });
  text('Qty', 309, 198, { bold: true, align: 'right' });
  text('Unit price', 424, 198, { bold: true, align: 'right' });
  text('Amount', right - 10, 198, { bold: true, align: 'right' });

  for (const [row, line] of lines.entries()) {
    const y = 229 + row * 29;
    text(line.item, left + 10, y, { max: 215 });
    text(String(line.quantity), 309, y, { max: 42, align: 'right' });
    text(formatMoney(line.price), 424, y, { max: 105, align: 'right' });
    text(formatMoney(line.quantity * line.price), right - 10, y, { max: 105, align: 'right' });
    ctx.fillStyle = '#e5ebe4';
    ctx.fillRect(left, y + 10, right - left, 1);
  }

  if (index === count - 1) {
    const y = 248 + lines.length * 29;
    ctx.fillStyle = '#173c33';
    ctx.fillRect(left, y, right - left, 47);
    text('Total', left + 13, y + 30, { color: 'white', size: 16, bold: true });
    text(formatMoney(billTotal(invoice.lines)), right - 13, y + 30, { color: 'white', size: 20, bold: true, align: 'right' });
  }

  text('BolBill', left, 799, { bold: true, color: secondaryInk });
  text(`${index + 1} / ${count}`, right, 799, { color: secondaryInk, align: 'right' });
  return canvas;
}

async function pdfImage(canvas) {
  const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  if (!image) throw new Error('Could not render invoice image');
  return { width: canvas.width, height: canvas.height, jpeg: new Uint8Array(await image.arrayBuffer()) };
}

export function encodePdf(images) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let position = 0;

  function append(part) {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    position += bytes.length;
  }

  function addObject(...contents) {
    const id = offsets.length;
    offsets.push(position);
    append(`${id} 0 obj\n`);
    contents.forEach(append);
    append('\nendobj\n');
  }

  append('%PDF-1.4\n');
  addObject('<< /Type /Catalog /Pages 2 0 R >>');
  const refs = images.map((_, index) => `${3 + index * 3} 0 R`).join(' ');
  addObject(`<< /Type /Pages /Kids [${refs}] /Count ${images.length} >>`);

  for (const [index, { jpeg, width, height }] of images.entries()) {
    const id = 3 + index * 3;
    const draw = `q\n${page.width} 0 0 ${page.height} 0 0 cm\n/Invoice Do\nQ\n`;
    addObject(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /XObject << /Invoice ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    addObject(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream');
    addObject(`<< /Length ${draw.length} >>\nstream\n${draw}endstream`);
  }

  const xref = position;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, '0')} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

export async function downloadInvoice(invoice) {
  const count = Math.ceil(invoice.lines.length / page.lines);
  const images = [];
  for (let index = 0; index < count; index++) {
    const lines = invoice.lines.slice(index * page.lines, (index + 1) * page.lines);
    images.push(await pdfImage(invoicePage(invoice, lines, index, count)));
  }
  const url = URL.createObjectURL(encodePdf(images));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${invoice.number}.pdf`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
