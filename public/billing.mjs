const englishNumbers = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const hindiNumbers = {
  zero: 0, shunya: 0, ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4,
  paanch: 5, panch: 5, chhe: 6, che: 6, chhah: 6, saat: 7, aath: 8, nau: 9,
  das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15,
  solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20,
  tees: 30, chalis: 40, pachas: 50, pachaas: 50, saath: 60,
  sattar: 70, assi: 80, nabbe: 90,
  'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5,
  'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11,
  'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'सोलह': 16, 'सत्रह': 17,
  'अठारह': 18, 'उन्नीस': 19, 'बीस': 20, 'तीस': 30, 'चालीस': 40,
  'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
};
const numbers = new Map([
  ...englishNumbers.map((name, value) => [name, value]),
  ...['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
    .map((name, index) => [name, (index + 2) * 10]),
  ...Object.entries(hindiNumbers),
]);
const scales = new Map([
  ['hundred', 100], ['sau', 100], ['सौ', 100],
  ['thousand', 1000], ['hazaar', 1000], ['hazar', 1000], ['हजार', 1000], ['हज़ार', 1000],
  ['lakh', 100000], ['laakh', 100000], ['लाख', 100000],
]);
const moneyUnit = 'each|per (?:piece|unit)|rupees?|rupay(?:e|a)?|rs|inr|रुपये|रुपए|रुपया|रु|प्रति पीस';
const labelsOnly = new RegExp(`^(?:${moneyUnit}|pcs?|pieces?|units?|ka|का)$`, 'iu');
const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2,
});

export const maxLines = 32;
export const maxQuantity = 9999;
export const maxPrice = 99_999_999;

export function normalizeSpeech(text) {
  return text
    .normalize('NFKC')
    .replace(/[०-९]/gu, digit => String(digit.codePointAt(0) - 0x0966))
    .replace(/(\d),(?=\d{2,3}(?:,\d|\s|[.।!?]|$))/gu, '$1')
    .replace(/₹\s*/gu, '₹ ')
    .replace(/[^\S\n]+/gu, ' ')
    .trim()
    .replace(/[.।!?]+$/u, '');
}

function numberPrefix(text) {
  const input = text.trimStart();
  const digits = input.match(/^\d+(?:\.\d{1,2})?(?![\p{L}\p{M}\d.])/u);
  if (digits) {
    return { value: Number(digits[0]), rest: input.slice(digits[0].length).trimStart() };
  }

  let group = 0;
  let total = 0;
  let previous = null;
  let consumed = 0;
  for (const token of input.matchAll(/[-\s]*([\p{L}\p{M}]+)/gu)) {
    if (token.index !== consumed) break;
    const word = token[1].toLowerCase();
    const value = numbers.get(word);
    const scale = scales.get(word);
    if (value !== undefined) {
      const compound = previous >= 20 && previous % 10 === 0 && value > 0 && value < 10;
      if (previous !== null && !compound) break;
      group += value;
      previous = value;
    } else if (scale && previous !== null) {
      if (scale === 100) {
        group *= scale;
      } else {
        total += group * scale;
        group = 0;
      }
      previous = null;
    } else if (!(word === 'and' && consumed > 0 && previous === null)) {
      break;
    }
    consumed += token[0].length;
  }
  return consumed ? { value: total + group, rest: input.slice(consumed).trimStart() } : null;
}

export function parsePrice(text) {
  const valueText = normalizeSpeech(text)
    .replace(/^(?:(?:₹|rs\.?|inr|rupees?)\s*)/iu, '')
    .replace(/^(?:it is|it's|woh|वो)\s+/iu, '');
  const parsed = numberPrefix(valueText);
  if (!parsed) return null;
  const remainder = parsed.rest.replace(new RegExp(`^(?:(?:${moneyUnit}|only|ka|का)\\s*)+$`, 'iu'), '');
  const paise = Math.round(parsed.value * 100);
  return !remainder && paise >= 0 && paise <= maxPrice ? paise : null;
}

function splitCustomer(text) {
  const named = text.match(/^(.+?)\s+(?:ke naam (?:pe|par)|के नाम (?:पे|पर))\s*[,;]?\s*(.*)$/iu);
  if (named) return { customer: named[1].trim(), items: named[2] };
  const english = text.match(/^(?:(?:make|create|start)\s+(?:an?\s+)?)?(?:invoice|bill|order)\s+for\s+(.+?)(?:\s*[,;:]\s*|\s+with\s+|$)(.*)$/iu);
  if (english) return { customer: english[1].trim(), items: english[2] };
  return { customer: '', items: text };
}

function parseLine(text) {
  const start = text.trim().replace(/^(?:add|include|aur|and|और|जोड़ो)\s+/iu, '');
  const quantity = numberPrefix(start);
  if (!quantity || !Number.isInteger(quantity.value) || quantity.value < 1 || quantity.value > maxQuantity) return null;
  const description = quantity.rest
    .replace(/^(?:(?:x|pcs?|pieces?|units?|पीस)\s+|of\s+)/iu, '')
    .trim();
  if (!description || labelsOnly.test(description)) return null;

  const priced = description.match(/^(.+?)(?:\s*[,;@]\s*|\s+(?:at|for)\s+|\s+(?=₹))(.+)$/iu);
  if (priced) {
    return { item: priced[1].trim(), quantity: quantity.value, price: parsePrice(priced[2]) };
  }
  const priceSuffix = new RegExp(`\\s+(?:${moneyUnit})$`, 'iu');
  if (priceSuffix.test(description)) {
    for (const token of description.matchAll(/\s+/gu)) {
      const price = parsePrice(description.slice(token.index).trim());
      if (price !== null) {
        return { item: description.slice(0, token.index).trim(), quantity: quantity.value, price };
      }
    }
  }
  return { item: description, quantity: quantity.value, price: null };
}

export function parseOrder(transcript) {
  const order = splitCustomer(normalizeSpeech(transcript));
  const segments = order.items.split(/(\s*[,;]\s*|\s+(?:and|aur|और)\s+|\n+)/iu);
  const lines = [];
  const unparsed = [];
  let current = '';

  function addCurrent() {
    if (!current.trim()) return;
    const line = parseLine(current);
    if (line) lines.push(line);
    else unparsed.push(current.trim());
  }

  for (let index = 0; index < segments.length; index += 2) {
    const segment = segments[index].trim();
    if (!segment) continue;
    if (current && parseLine(segment)) {
      addCurrent();
      current = segment;
    } else if (current && parsePrice(segment) !== null) {
      current += segments[index - 1] + segment;
    } else if (current) {
      addCurrent();
      current = segment;
    } else {
      current = segment;
    }
  }
  addCurrent();
  return { customer: order.customer, lines, unparsed };
}

function itemKey(item) {
  return item.toLowerCase()
    .replace(/क्लच\s+केबल(?:्स)?/gu, 'clutch cable')
    .replace(/ब्रेक\s+शू(?:ज़|ज)?/gu, 'brake shoe')
    .replace(/\b(\w+?)(?:s)\b/gu, '$1')
    .trim();
}

export function parseChange(transcript, lines) {
  const text = normalizeSpeech(transcript);
  const english = text.match(/^(?:change|set|make)\s+(?:(unit price|price|quantity)\s+(?:of|for)\s+)?(.+?)\s+to\s+(.+)$/iu);
  const hinglishPrice = text.match(/^(.+?)\s+(?:ka rate|ki price|की कीमत|का रेट)\s+(.+?)\s+(?:kar do|कर दो)$/iu);
  const hinglish = text.match(/^(.+?)\s+(\S+(?:\s+\S+)*?)\s+(?:kar do|कर दो)$/iu);

  for (const [index, line] of lines.entries()) {
    const key = itemKey(line.item);
    if (english && itemKey(english[2]) === key) {
      const field = english[1]?.toLowerCase().includes('price') ? 'price' : 'quantity';
      const value = readChange(field, english[3]);
      return value === null ? null : { index, field, value };
    }
    if (hinglishPrice && itemKey(hinglishPrice[1]) === key) {
      const value = parsePrice(hinglishPrice[2]);
      return value === null ? null : { index, field: 'price', value };
    }
    if (hinglish) {
      const instruction = text.replace(/\s+(?:kar do|कर दो)$/iu, '');
      for (const token of instruction.matchAll(/\s+/gu)) {
        if (itemKey(instruction.slice(0, token.index)) !== key) continue;
        const value = readChange('quantity', instruction.slice(token.index));
        return value === null ? null : { index, field: 'quantity', value };
      }
    }
  }
  return null;
}

function readChange(field, text) {
  if (field === 'price') return parsePrice(text);
  const parsed = numberPrefix(text);
  return parsed && !parsed.rest && Number.isInteger(parsed.value)
    && parsed.value > 0 && parsed.value <= maxQuantity ? parsed.value : null;
}

export function isConfirmation(text) {
  return /^(?:yes|confirm|yes,? (?:confirm|make the (?:bill|invoice))|(?:make|create|finalize) (?:the )?(?:bill|invoice)|(?:haan|han),? (?:bill bana do|confirm)|bill bana do|(?:हाँ|हां)[, ]+बिल बना दो|बिल बना दो)$/iu.test(normalizeSpeech(text));
}

export const formatMoney = paise => currency.format(paise / 100);
export const billTotal = lines => lines.reduce((total, line) => total + line.quantity * (line.price ?? 0), 0);
