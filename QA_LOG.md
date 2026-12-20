# QA log

## What changed after testing

A **false positive** hides useful text. A **false negative** leaves sensitive text visible. Both matter. A higher redaction count can mean more mistakes.

| What went wrong | What changed | How to check it |
| --- | --- | --- |
| A purchase date became `[PHONE]`. | Protect dates and timestamps before scanning numbers. | The date and phone appear together in [case 2](TESTS_AND_LIMITATIONS.md#2-one-ticket-two-inputs). |
| A 17-column row arrived with 15 values. A line break inside the description also looked like a new record. | The file parser respects quotes, pads missing trailing fields and logs the count. | Upload the TSV in case 2. Look for one record and two padded fields. |
| Spreadsheet rules rejected unrelated pasted text. | The textarea now scans content independently of uploads. | Paste the same row after uploading it. The log should say `textarea`. |
| Names in greetings, signatures and contact lines survived. Ordinary phrases such as “Contact Info” also got masked. | Add context checks for names and exclusions for common interface terms. | Run the name and prose checks in `regression.test.js`. |
| Prices, product IDs and numbered lists looked like phones or cards. | Check numeric formats, surrounding words and card checksums. | Compare the valid and invalid examples in the test guide. |
| The scanner hid both `Bearer` and its value. | Prevent a second rule from masking the label. | Expect one token hit on the Authorization header. |
| A four-group number passed through without a card label. An earlier rule could also leave the last few digits exposed. | Check the complete sequence first. Add the four-group fallback. | Test lengths 13 through 19 and check for leftover digits. |
| Sensitive values appeared in URL parameters and ordinary columns. | Scan inline text as well as sensitive fields. | Try the URL and custom CSV examples. |
| A long description appeared cut off. | Keep the full masked value and warn when the display wraps or scrolls. | Compare the last words in the preview and download. A bad match can still consume adjacent text. |

## What the dataset check showed

I used a public Kaggle support-ticket dataset locally. The first 25 records showed no confirmed errors in the initial review. The full 8,469-row scan flagged 24 high-confidence name misses and at least 83 rows with likely incorrect masks.

| Historical check | Replacements | What changed |
| --- | ---: | --- |
| Initial full scan | 34,143 | Found errors that the small sample missed. |
| Context and number rules | 34,153 | 230 descriptions changed. The previously flagged cases were rechecked. |
| Adaptive input handling | 34,156 | Three more descriptions changed. Row 3261 contained an ID-like value, 3839 a username and 7751 a gender value. The ID may have been technical. |

Row numbers start at 1 after the header. These are historical counts from before the later Bearer and grouped-card fixes. The records had no independently verified labels for every sensitive value. The counts cannot establish precision or recall. The raw CSV and individual customer records are excluded from the repository.

## Repeat the public checks

From the repository root with Node.js 22 or later, run both commands.

```sh
node regression.test.js
node fixtures/verify.js
```

The first checks redaction and classification with synthetic data. The second runs the browser’s table parser against [a fictional multiline ticket](fixtures/edge-cases.sample.txt). For a manual check, save a copy as `.tsv` and upload it. A `.txt` file uses the plain-text path.

## Reading the Git history

The first five commits reconstruct earlier development stages. Their dates reflect publication. Use the current branch for evaluation.

| Commit | Change |
| --- | --- |
| [134b0e1](https://github.com/udaybhansingh1/clean-desk-triage/commit/134b0e14494199a1eceb748082dc19168f7f5a38) | Initial interface and redactor |
| [e996307](https://github.com/udaybhansingh1/clean-desk-triage/commit/e996307779f4c59aa676c91eade7b8379615bd9f) | Date and timestamp protection |
| [0ddc8d5](https://github.com/udaybhansingh1/clean-desk-triage/commit/0ddc8d53f4f64932ff52302f802981fb87d0b99e) | Quoted records and trailing blanks |
| [7644de6](https://github.com/udaybhansingh1/clean-desk-triage/commit/7644de6cc1348a64202fc4fa5a2f7d49907b3327) | Independent input paths |
| [e8a210b](https://github.com/udaybhansingh1/clean-desk-triage/commit/e8a210b56ec68311b143cf60aac0ec43f2171355) | Synthetic fixtures and verification notes |
| [c08b003](https://github.com/udaybhansingh1/clean-desk-triage/commit/c08b00333ae18cdc2cb3cc79c42cc57c1987871f) | Bearer headers and grouped card numbers |
| [51cb805](https://github.com/udaybhansingh1/clean-desk-triage/commit/51cb805c439857a93538dd784f944890e8ef11e1) | Test matrix and scope boundaries |

See [Tests and limitations](TESTS_AND_LIMITATIONS.md) for the cases that still need human judgment.
