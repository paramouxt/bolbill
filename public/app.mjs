import { billTotal, formatMoney, isConfirmation, maxLines, parseChange, parseOrder, parsePrice } from './billing.mjs';
import { downloadInvoice } from './pdf.mjs';

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  'mic', 'language', 'voice-status', 'voice-hint', 'feedback', 'heard', 'heard-text',
  'choices', 'sample', 'mute', 'dictation', 'transcript', 'apply-text', 'bill-meta',
  'badge', 'shop', 'customer', 'line-items', 'empty', 'total-label', 'total-hint',
  'total', 'edit', 'confirm', 'new', 'download', 'edit-dialog', 'edit-form',
  'edit-cancel', 'edit-lines', 'edit-add', 'edit-row',
].map(id => [id, byId(id)]));

const samples = {
  hinglish: 'Ravi Garage ke naam pe do clutch cables, 120 each, aur ek brake shoe.',
  hindi: 'रवि गैराज के नाम पर दो क्लच केबल, १२० रुपये, और एक ब्रेक शू।',
  english: 'Invoice for Ravi Garage, two clutch cables at 120 each and one brake shoe.',
};
const locale = { english: 'en-IN', hindi: 'hi-IN', hinglish: 'en-IN' };
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const fullDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
let shopName = 'My shop';
let draft = { customer: '', lines: [] };
let invoice = null;
let recording = null;
let choice = null;
let muted = false;

function pick(en, hi, mixed) {
  return { english: en, hindi: hi, hinglish: mixed }[ui.language.value];
}

function speak(text) {
  if (muted || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = locale[ui.language.value];
  utterance.rate = 0.95;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

function reply(text, aloud = true) {
  ui.feedback.textContent = text;
  if (aloud) speak(text);
}

function missingPrice() {
  return draft.lines.findIndex(line => line.price === null);
}

function canConfirm() {
  return Boolean(draft.customer && draft.lines.length && missingPrice() < 0 && !choice);
}

function reviewPrompt() {
  const line = draft.lines[missingPrice()];
  if (!draft.lines.length) {
    return pick('Say the customer’s name and what they bought.', 'ग्राहक का नाम और सामान बताइए।', 'Customer ka naam, items aur prices bataiye.');
  }
  if (!draft.customer) {
    return pick('Who is this bill for?', 'यह बिल किसके नाम पर बनाना है?', 'Bill kis naam pe banana hai?');
  }
  if (line) {
    return pick(`What is the unit price for ${line.item}?`, `${line.item} की एक पीस की कीमत कितनी है?`, `${line.item} ek piece kitne ka?`);
  }
  const total = formatMoney(billTotal(draft.lines));
  const items = draft.lines.length <= 3
    ? draft.lines.map(line => `${line.quantity} × ${line.item}`).join(', ') + '. '
    : '';
  return items + pick(`Total ${total}. Shall I make the invoice?`, `कुल ${total}। बिल बना दूँ?`, `Total ${total}. Bill bana doon?`);
}

function updateDraft(notice = '', aloud = true) {
  render();
  reply([notice, reviewPrompt()].filter(Boolean).join(' '), aloud);
}

function setVoiceStatus(text, state) {
  ui['voice-status'].textContent = text;
  ui['voice-status'].dataset.state = state;
}

function render() {
  const display = invoice ?? draft;
  const lines = display.lines;
  ui.shop.textContent = invoice?.shop ?? shopName;
  ui.customer.textContent = display.customer || '—';
  ui['bill-meta'].textContent = invoice
    ? `${invoice.number} · ${invoice.date}`
    : lines.length ? 'Check the details before confirming.' : 'Your draft will appear here.';
  ui.badge.textContent = invoice ? 'Confirmed' : 'Draft';
  ui.badge.classList.toggle('final', Boolean(invoice));
  ui.empty.hidden = Boolean(lines.length);
  ui['line-items'].replaceChildren(...lines.map(line => {
    const row = document.createElement('tr');
    const values = [line.item, line.quantity, line.price === null ? 'Needed' : formatMoney(line.price), line.price === null ? '—' : formatMoney(line.quantity * line.price)];
    for (const [index, value] of values.entries()) {
      const cell = row.insertCell();
      cell.textContent = value;
      cell.classList.toggle('missing', index === 2 && line.price === null);
    }
    return row;
  }));
  const incomplete = lines.some(line => line.price === null);
  ui['total-label'].textContent = incomplete ? 'Subtotal so far' : 'Total';
  ui['total-hint'].textContent = incomplete ? 'Add missing unit prices to confirm.' : '';
  ui.total.textContent = formatMoney(billTotal(lines));
  ui.confirm.disabled = !canConfirm() || Boolean(recording);
  ui.confirm.hidden = Boolean(invoice);
  ui.edit.hidden = Boolean(invoice);
  ui.new.hidden = !invoice;
  ui.download.hidden = !invoice;
  ui.mic.disabled = !Recognition || Boolean(invoice);
  ui.language.disabled = Boolean(recording);
  ui.sample.hidden = Boolean(invoice || draft.lines.length || draft.customer);
  ui.dictation.hidden = Boolean(invoice);
  ui['apply-text'].disabled = Boolean(invoice);
  ui.choices.hidden = !choice;
  ui.choices.replaceChildren(...(choice?.prices ?? []).map(price => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = formatMoney(price);
    button.addEventListener('click', () => applyPrice(choice.index, price));
    return button;
  }));
}

function showHeard(text) {
  ui.heard.hidden = !text;
  ui['heard-text'].textContent = text;
}

function applyPrice(index, price) {
  draft.lines[index].price = price;
  choice = null;
  updateDraft();
}

function finishInvoice() {
  if (invoice || !canConfirm()) return;
  const now = new Date();
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(3)), byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  invoice = {
    ...draft,
    shop: shopName,
    date: fullDate.format(now),
    number: `BB-${suffix}`,
  };
  setVoiceStatus('Invoice confirmed', 'ready');
  ui['voice-hint'].textContent = 'Start a new invoice to record again.';
  render();
  reply(pick('Invoice ready. You can download the PDF.', 'आपका बिल तैयार है। पीडीएफ डाउनलोड कर सकते हैं।', 'Bill tayyar hai. PDF download kar sakte hain.'));
  ui.download.focus();
}

function tryPrice(text, alternatives, index) {
  const price = parsePrice(text);
  if (price === null) return false;
  const candidatePrices = [price];
  for (const alternative of alternatives) {
    const candidate = parsePrice(alternative);
    if (candidate !== null && !candidatePrices.includes(candidate)) candidatePrices.push(candidate);
  }
  if (candidatePrices.length > 1) {
    choice = { index, prices: candidatePrices.slice(0, 2) };
    render();
    const first = formatMoney(choice.prices[0]);
    const second = formatMoney(choice.prices[1]);
    reply(pick(`Did you say ${first} or ${second}?`, `कीमत ${first} है या ${second}?`, `Price ${first} hai ya ${second}?`));
  } else {
    applyPrice(index, price);
  }
  return true;
}

function processWords(words, alternatives = []) {
  const text = words.trim().slice(0, 800);
  if (!text || invoice) return;
  showHeard(text);

  if (isConfirmation(text)) {
    if (canConfirm()) finishInvoice();
    else if (choice) reply(ui.feedback.textContent);
    else reply(reviewPrompt());
    return;
  }

  const correction = parseChange(text, draft.lines);
  if (correction) {
    draft.lines[correction.index][correction.field] = correction.value;
    if (choice?.index === correction.index && correction.field === 'price') choice = null;
    if (choice) reply(ui.feedback.textContent);
    else updateDraft();
    render();
    return;
  }

  if (choice) {
    if (!tryPrice(text, alternatives, choice.index)) reply(ui.feedback.textContent);
    return;
  }

  const neededPrice = missingPrice();
  if (draft.customer && neededPrice !== -1 && tryPrice(text, alternatives, neededPrice)) return;

  const order = parseOrder(text);
  if (order.lines.length || order.customer) {
    if (draft.lines.length + order.lines.length > maxLines) {
      reply(`This invoice can hold up to ${maxLines} items. Edit the draft before adding more.`);
      return;
    }
    draft.customer = (order.customer || draft.customer).slice(0, 80);
    draft.lines.push(...order.lines.map(line => ({ ...line, item: line.item.slice(0, 100) })));
    const partial = order.unparsed.length
      ? pick('I missed part of that order. Please repeat the missing item.', 'ऑर्डर का एक हिस्सा सुनाई नहीं दिया। छूटा हुआ सामान फिर से बताइए।', 'Order ka ek hissa sunai nahi diya. Chhoota hua item phir se bataiye.')
      : '';
    updateDraft(partial);
    return;
  }

  if (draft.lines.length && !draft.customer && !/\d/u.test(text) && !/^(?:change|edit|set|add)\b/iu.test(text)) {
    draft.customer = text.replace(/[.!।?]+$/u, '').slice(0, 80);
    updateDraft();
    return;
  }

  const retry = pick('I missed that. Please repeat it.', 'सुनाई नहीं दिया। फिर से बताइए।', 'Sunai nahi diya. Phir se bataiye.');
  updateDraft(retry);
}

const recognitionErrors = {
  'no-speech': 'I didn’t hear anything. Try the mic again.',
  'not-allowed': 'The microphone is blocked. Allow it in your browser or dictate with Wispr Flow below.',
  'service-not-allowed': 'Speech recognition is blocked in this browser. Use Wispr Flow below.',
  'audio-capture': 'No microphone was found. Connect one or use the text option below.',
  network: 'Speech recognition is unavailable. Check your connection or dictate with Wispr Flow below.',
  'language-not-supported': 'This voice language is unavailable here. Try a different language or use Wispr Flow below.',
};

function resetMic() {
  ui.mic.setAttribute('aria-pressed', 'false');
  ui.mic.setAttribute('aria-label', 'Start recording');
  ui['voice-hint'].textContent = Recognition ? 'Tap the mic to start.' : 'Dictate with Wispr Flow below.';
  setVoiceStatus(Recognition ? 'Ready to listen' : 'Browser mic unavailable', Recognition ? 'ready' : 'error');
  render();
}

function toggleMic() {
  if (recording) {
    recording.recognition.stop();
    ui['voice-hint'].textContent = 'Processing what you said…';
    setVoiceStatus('Processing', 'listening');
    return;
  }
  window.speechSynthesis?.cancel();
  const recognition = new Recognition();
  const session = { recognition, result: null, error: '' };
  recording = session;
  recognition.lang = locale[ui.language.value];
  recognition.interimResults = true;
  recognition.maxAlternatives = 3;
  recognition.onresult = event => {
    if (recording !== session) return;
    const result = event.results[event.resultIndex];
    showHeard(result[0].transcript);
    if (result.isFinal) session.result = Array.from(result);
  };
  recognition.onerror = event => { session.error = event.error; };
  recognition.onend = () => {
    if (recording !== session) return;
    recording = null;
    resetMic();
    if (session.error || !session.result) {
      setVoiceStatus('Try again', 'error');
      reply(recognitionErrors[session.error || 'no-speech'] ?? 'Recognition stopped. Try again or use the text option.', false);
      return;
    }
    const [primary, ...rest] = session.result;
    if (primary.confidence > 0 && primary.confidence < 0.33) {
      reply('I’m not sure I heard that clearly. Please repeat it or correct the draft.');
      return;
    }
    const alternatives = rest
      .filter(entry => entry.confidence > 0 && primary.confidence - entry.confidence < 0.18)
      .map(entry => entry.transcript);
    processWords(primary.transcript, alternatives);
  };
  try {
    recognition.start();
    ui.mic.setAttribute('aria-pressed', 'true');
    ui.mic.setAttribute('aria-label', 'Finish recording');
    ui['voice-hint'].textContent = 'Speak now. Tap again when finished.';
    setVoiceStatus('Listening', 'listening');
    render();
  } catch {
    recording = null;
    resetMic();
    setVoiceStatus('Microphone unavailable', 'error');
    reply('Could not start the mic. Try again or dictate with Wispr Flow below.', false);
  }
}

function stopRecording() {
  if (!recording) return;
  const { recognition } = recording;
  recording = null;
  recognition.abort();
  resetMic();
}

function addEditRow(line = { item: '', quantity: 1, price: null }) {
  const row = ui['edit-row'].content.firstElementChild.cloneNode(true);
  row.querySelector('[name="item"]').value = line.item;
  row.querySelector('[name="quantity"]').value = line.quantity;
  row.querySelector('[name="price"]').value = line.price === null ? '' : line.price / 100;
  row.querySelector('.remove').addEventListener('click', () => {
    row.remove();
    ui['edit-add'].disabled = false;
  });
  ui['edit-lines'].append(row);
  ui['edit-add'].disabled = ui['edit-lines'].childElementCount >= maxLines;
  return row;
}

ui.mic.addEventListener('click', toggleMic);
ui.sample.addEventListener('click', () => {
  stopRecording();
  processWords(samples[ui.language.value]);
});
ui['apply-text'].addEventListener('click', () => {
  stopRecording();
  processWords(ui.transcript.value);
  ui.transcript.value = '';
});
ui.mute.addEventListener('click', () => {
  muted = !muted;
  if (muted) window.speechSynthesis?.cancel();
  ui.mute.setAttribute('aria-pressed', String(muted));
  ui.mute.textContent = muted ? 'Unmute replies' : 'Mute replies';
});
ui.language.addEventListener('change', () => {
  if (!invoice && !choice) updateDraft('', false);
});
ui.confirm.addEventListener('click', finishInvoice);
ui.download.addEventListener('click', async () => {
  ui.download.disabled = true;
  try {
    await downloadInvoice(invoice);
  } catch (error) {
    console.error(error);
    reply('The PDF could not be saved. Please try again.', false);
  } finally {
    ui.download.disabled = false;
  }
});
ui.new.addEventListener('click', () => {
  choice = null;
  draft = { customer: '', lines: [] };
  invoice = null;
  showHeard('');
  ui.transcript.value = '';
  resetMic();
  updateDraft('', false);
  (Recognition ? ui.mic : ui.dictation.querySelector('summary')).focus();
});

ui.edit.addEventListener('click', () => {
  stopRecording();
  ui['edit-form'].elements.shop.value = shopName;
  ui['edit-form'].elements.customer.value = draft.customer;
  ui['edit-lines'].replaceChildren();
  ui['edit-add'].disabled = false;
  draft.lines.forEach(addEditRow);
  ui['edit-dialog'].showModal();
});
ui['edit-cancel'].addEventListener('click', () => ui['edit-dialog'].close());
ui['edit-add'].addEventListener('click', () => addEditRow().querySelector('[name="item"]').focus());
ui['edit-form'].addEventListener('submit', event => {
  event.preventDefault();
  const lines = Array.from(ui['edit-lines'].children, row => {
    const price = row.querySelector('[name="price"]').value;
    return {
      item: row.querySelector('[name="item"]').value.trim(),
      quantity: Number(row.querySelector('[name="quantity"]').value),
      price: price === '' ? null : parsePrice(price),
    };
  });
  shopName = event.currentTarget.elements.shop.value.trim() || 'My shop';
  draft = { customer: event.currentTarget.elements.customer.value.trim(), lines: lines.filter(line => line.item) };
  choice = null;
  ui['edit-dialog'].close();
  updateDraft();
});

resetMic();
