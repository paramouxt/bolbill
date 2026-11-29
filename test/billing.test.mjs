import { test } from 'node:test';
import assert from 'node:assert/strict';
import { billTotal, isConfirmation, parseChange, parseOrder, parsePrice } from '../public/billing.mjs';
import { encodePdf } from '../public/pdf.mjs';

test('Hinglish order keeps the unspoken price empty, then price and correction yield ₹540', () => {
  const order = parseOrder('Ravi Garage ke naam pe do clutch cables, 120 each, aur ek brake shoe.');
  assert.deepEqual(order, {
    customer: 'Ravi Garage',
    lines: [
      { item: 'clutch cables', quantity: 2, price: 12000 },
      { item: 'brake shoe', quantity: 1, price: null },
    ],
    unparsed: [],
  });
  order.lines[1].price = parsePrice('180 rupaye');
  assert.equal(billTotal(order.lines), 42000);
  const change = parseChange('Clutch cables teen kar do', order.lines);
  assert.deepEqual(change, { index: 0, field: 'quantity', value: 3 });
  order.lines[change.index][change.field] = change.value;
  assert.equal(billTotal(order.lines), 54000);
  assert.equal(isConfirmation('Haan, bill bana do.'), true);
});

test('Hindi script, Devanagari numerals and English item words work together', () => {
  const order = parseOrder('रवि गैराज के नाम पर दो क्लच केबल, १२० रुपये, और एक brake shoe।');
  assert.equal(order.customer, 'रवि गैराज');
  assert.deepEqual(order.lines, [
    { item: 'क्लच केबल', quantity: 2, price: 12000 },
    { item: 'brake shoe', quantity: 1, price: null },
  ]);
  assert.deepEqual(parseChange('clutch cable तीन कर दो', order.lines), { index: 0, field: 'quantity', value: 3 });
  assert.equal(parsePrice('एक सौ अस्सी रुपये'), 18000);
});

test('the same input syntax works for another retail category and compound spoken prices', () => {
  const order = parseOrder('Invoice for Maya, one chocolate cake at 650 and six cupcakes at one hundred and twenty each.');
  assert.equal(order.customer, 'Maya');
  assert.equal(order.lines.length, 2);
  assert.equal(billTotal(order.lines), 137000);
  assert.deepEqual(parseChange('Change price of cupcakes to 62.50', order.lines), { index: 1, field: 'price', value: 6250 });
});

test('missing or implausible amounts are not silently accepted', () => {
  assert.equal(parsePrice('fifteen or fifty'), null);
  assert.equal(parsePrice('1000.999'), null);
  assert.equal(parsePrice('₹ 10,00,000'), null);
  assert.equal(parsePrice('-120'), null);
  assert.equal(parsePrice('0.50'), 50);
  assert.equal(parseOrder('Invoice for Maya, two mugs at unclear').lines[0].price, null);
  assert.equal(parseChange('change mugs to 0', [{ item: 'mugs' }]), null);
  assert.equal(isConfirmation('Do not make the bill'), false);
});

test('PDF cross-reference offsets point at each object, including binary image streams', async () => {
  const image = { width: 2, height: 2, jpeg: new Uint8Array([255, 216, 128, 255, 217]) };
  const blob = encodePdf([image, image]);
  const bytes = Buffer.from(await blob.arrayBuffer());
  const text = bytes.toString('latin1');
  const offset = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.equal(blob.type, 'application/pdf');
  assert.equal(text.slice(offset, offset + 4), 'xref');
  assert.match(text, /\/Count 2/);
  const entries = text.slice(offset).split('\n').slice(3, 11);
  entries.forEach((entry, index) => {
    const position = Number(entry.split(' ')[0]);
    assert.equal(text.slice(position, position + 7), `${index + 1} 0 obj`);
  });
});
