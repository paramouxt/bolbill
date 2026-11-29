# BolBill

BolBill turns a spoken sale into a reviewable invoice for small businesses in India. The demo uses a two-wheeler spare-parts shop. The same workflow accepts other items, such as cakes or tailoring services.

[Round 2 pitch deck](BolBill_Pitch_Deck.pdf)

## Run the prototype

```sh
docker compose up
```

Open [http://localhost:3000](http://localhost:3000). No account, dependencies to install, environment file, or API keys are required. Chrome is the recommended browser for microphone input.

For local development with Node.js 20 or later:

```sh
npm start
npm test
```

## Try the voice flow

1. Choose **Hinglish**, tap the mic, say “Ravi Garage ke naam pe do clutch cables, 120 each, aur ek brake shoe,” and tap again when finished. The draft shows two items and asks for the brake shoe price.
2. Start the mic again and say “180 rupaye.” The total becomes **₹420.00**.
3. Say “Clutch cables teen kar do.” The total becomes **₹540.00**.
4. Say “Haan, bill bana do.” Download the PDF from the preview.

The English equivalent starts with “Invoice for Ravi Garage, two clutch cables at 120 each and one brake shoe.” Try “Change clutch cables to three” and “Confirm” in English. For another business, try “Invoice for Maya, one chocolate cake at 650 and six cupcakes at 60 each.”

**Try sample order** starts a draft with a known phrase. **Type or dictate with Wispr Flow** accepts the same phrases if the browser microphone is unavailable. Focus the box and use your Wispr Flow dictation shortcut (or type), then select **Use these words**. **Edit draft** lets you change the shop name and verify or correct any field.

## Dependencies and limits

- The mic uses the browser’s Web Speech API. Speech availability, accents and code-switching depend on the browser and its speech service. On browsers that process recognition remotely, the browser provider receives audio and needs a connection. The app server does not receive or store audio, draft details or PDFs.
- Browser speech synthesis reads prompts aloud when a suitable voice is available. Prompts remain visible on screen. Browser microphone access is needed for the mic path.
- The local parser supports common Hindi, Hinglish and English invoice phrases. Unclear fields stay pending, the owner can correct them, and quantities and prices are calculated in paise. The prototype creates basic invoice PDFs. GST configuration, reconciliation and persistent invoice history are outside this prototype.

References: [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) · [Docker Compose](https://docs.docker.com/compose/gettingstarted/)

## Record the hackathon demo

Aim for about two minutes. Use the microphone or Wispr Flow with dummy customer data.

| Time | Show and say |
| --- | --- |
| 0:00–0:20 | “BolBill lets a small business owner make a bill by speaking. Here’s a spare-parts sale at a busy counter.” |
| 0:20–0:55 | Speak the sample order. Show the two line items and the question about the brake shoe price. Say “180 rupaye” and show the ₹420 total. |
| 0:55–1:25 | Say “Clutch cables teen kar do.” Show the ₹540 total. Confirm by voice, download the PDF and open it. |
| 1:25–1:55 | “A bakery or tailor can use the same flow. We want to test it with 10 Bengaluru businesses and see whether it cuts billing time by 30% while maintaining accuracy.” |
