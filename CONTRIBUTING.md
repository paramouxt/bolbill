# Contributing to BolBill

BolBill turns a spoken sale into a reviewable invoice for small businesses in India. Contributions that make billing faster or more accurate for a real shop counter are welcome.

## Run it locally

```sh
docker compose up
```

Open http://localhost:3000. Chrome is recommended for microphone input.

For development with Node.js 20 or later:

```sh
npm start
npm test
```

## Before you open a pull request

- Run `npm test` and make sure everything passes.
- If you change the invoice parser, add a test with the exact spoken phrase, in English, Hindi or Hinglish.
- Keep quantities and prices calculated in paise. Never use floating point for money.
- Unclear fields must stay pending for the owner to correct. BolBill never guesses a price.
- Do not commit customer data, real invoices or API keys.

## Good first contributions

- New spoken phrase patterns for the parser, with tests.
- Invoice PDF layout improvements.
- Documentation and demo fixes.
