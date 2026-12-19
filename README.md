# Clean Desk Triage

Clean Desk Triage masks sensitive information in support tickets before assigning severity. It also scans local files for personally identifiable information (PII) and secrets. The browser runs the rules locally. No backend, package installation, API key or build step is required.

**Treat the result as a draft for human review.** A match count tells you how many replacements the engine made. It cannot tell you how many secrets remain.

For a one-minute summary, see [Interview QA](INTERVIEW_QA.md). The [verification log](QA_LOG.md) maps each commit to a test.

## Run the app

1. Open [index.html](index.html) in a modern browser. Billing Outage is a synthetic example. Login Loop and Refund Dispute exercise the other severity levels.
2. Paste a ticket and choose **Redact & Triage**. Check the masked text, severity, category totals and audit events.
3. Select Pending, Approved or Rejected. Download the JSON receipt or masked text. Editing the input clears the previous result and approval.
4. For a file, choose **Upload file**. The file panel has its own input state and export. **Run Built-In Edge Cases** loads nine synthetic records.

A simple smoke test uses this fictional ticket.

```text
Contact Maya at maya@example.org. Checkout is down for all customers.
HTTP 503 on 2021-03-22 12:12:12. Billing zip code is: 71701.
```

The expected severity is **P1**. The checklist should count one name, one email and one ZIP.

```text
Contact [NAME] at [EMAIL]. Checkout is down for all customers.
HTTP 503 on 2021-03-22 12:12:12. Billing zip code is: [ZIP].
```

## Technology choices

| Technology | What it does and why |
| --- | --- |
| HTML5 and CSS Grid/Flexbox | Native inputs, buttons and tables support a responsive two-pane workspace. The panes stack on narrower screens. |
| Vanilla JavaScript | The same functions run in the browser and Node tests. Small, directly loaded scripts keep local use and code inspection straightforward. |
| Regular expressions, field labels and checksums | Deterministic rules make each replacement reproducible. Context and Luhn checks help distinguish payment cards from unrelated numbers. These heuristics can still be wrong. |
| File, Blob, Streams and TextDecoderStream | The browser reads selected files. Incremental UTF-8 decoding lets the table parser pause between batches without splitting a quoted record. |
| JSON.parse and a token walk | Validation catches malformed JSON. Replacing only matched tokens preserves whitespace, duplicate keys, ordering and untouched numeric literals without rounding them. |
| DOM text nodes and Blob downloads | Ticket content is rendered as text. Object URLs generate local receipts and reports without an export service. |
| Node.js and node:assert/strict | The development-only regression suite checks exact strings and counts without a test framework or package manager. |

## Architecture and data flow

| Module | Responsibility |
| --- | --- |
| [index.html](index.html) and [style.css](style.css) | Layout, local assets, content security policy, file controls and the offline fixture copy. |
| [app.js](app.js) | Textarea state, redaction action, severity badge, review controls, timestamped events, wrap warnings and downloads. |
| [triage.js](triage.js) | Field categorization, content masking, row processing, JSON traversal, hit counts and severity rules. |
| [csv.js](csv.js) | File dispatch, streaming CSV/TSV parser, batch controls, preview, fallback and export. |
| [edge-cases.csv](edge-cases.csv) and [regression.test.js](regression.test.js) | Synthetic examples for interactive checks and assertions for automated regression tests. |

### Independent input paths

- **Textarea** always runs a content scan. Tabs, quotes and pasted headers are ordinary text. A previous upload cannot supply a schema. Upload a table when you need column-level protection for values such as a bare age or first name.
- **CSV and TSV** use the first logical record as headers. The parser handles quoted separators, embedded newlines and doubled quotes. It pads missing trailing fields and logs the count. It keeps excess values in generated columns. The first 25 records run automatically. Stop pauses between records. Next 25 resumes. Changing the column view restarts the run. The report includes all columns and all processed batches. Check the processed row count before treating a report as complete.
- **JSON** uses field names and scans nested values. Invalid JSON falls back to a content scan and a text download. A malformed table also falls back to text. The audit message identifies this change because field-level protection is lost.
- **TXT, LOG and MD** receive a content scan. Markdown and log fragments remain plain text. Format selection uses the filename and a short content sample for delimiter detection or unknown extensions.

### Detection and decisions

1. For structured input, normalize field labels for matching, including common camelCase and underscore variants. Replace a nonblank sensitive field as a unit. Scan every other cell for inline PII, including subjects and product metadata. Empty fields remain blank.
2. Check credentials, bearer values, URL secrets, identifiers, email variants and contextual names. Protect dates, timestamps, version strings, percentages and HTTP status patterns before broad numeric matching. Use surrounding labels and number formats for postal, phone and payment candidates.
3. Count replacements under `NAME`, `EMAIL`, `PHONE`, `AGE`, `GENDER`, `ZIP`, `NUMBER`, `TOKEN`, `CREDENTIAL` and `ADDRESS`. A fully masked field contributes one hit even if it contains multiple sensitive values.
4. Classify the masked ticket. P1 covers outage, critical, breach, data loss and widespread impact terms. P2 covers login, access, failure, error and urgency terms. P1 wins ties. Other tickets default to P3.
5. Record the mode and category summary. The ticket JSON receipt includes masked text, counts, severity, approval and events. File exports contain the masked document or processed rows. The review control records a decision and does not block downloads.

## Failure history and engineering responses

| Observed failure | Cause and response |
| --- | --- |
| Dates became phone numbers, including a purchase date like `2021-03-22`. | The numeric matcher accepted hyphenated digit runs. Protected spans now isolate date and timestamp formats before numeric matching. |
| A status-code exception risked exposing phone numbers with a 503 area code. | Recognize HTTP context and test complete phone formats, including a synthetic 503 number. |
| Versions, decimals, prices, year ranges, IP-like sequences and numbered lists were masked. | Replace broad digit grouping with bounded phone patterns, numeric context checks and exclusions for technical data. |
| Product IDs, URL paths, order numbers and file identifiers became phones or cards. | Check identifier labels, URL context and formatting. Require stronger evidence for cards. Short order numbers also have a negative regression case. |
| A phone match swallowed the next digit. A later tightening missed grouped phones. | Bound the phone formats and test both adjacent digits and alternative grouping. |
| Customer fields were missed when content alone was ambiguous. | Add field-level masking for names, emails, ages and genders, then generalize to sensitive labels in each uploaded file. Blank resolutions and timestamps stay blank. |
| Free text inside other columns could bypass checks. | Scan non-sensitive columns too. Test a contact name inside a ticket subject. |
| Single names, repeated introductions, signatures, multiline contacts, middle initials, quoted nicknames and mixed-case surnames escaped masking. | Add context-specific patterns, match known row names and test whole replacements so fragments are less likely to survive. |
| Contact labels, sentence starters, product names and file names became people. | Exclude common interface terms and product contexts. Guard signature rules against commands such as “Read the instructions.” |
| Address-related ZIPs survived while unrelated numbers risked masking. | Recognize postal labels, billing and address cues, and locality formats. Limit context across sentence boundaries. |
| Obfuscated emails were missed. Handles, template variables and ordinary “at” phrases caused false matches. | Separate ordinary addresses from explicit obfuscations and test programming syntax and non-email text. |
| API-related prose and programming key names looked like secrets. Real secrets in URLs survived. | Match credential values, recognized token paths and query parameters. Avoid masking a generated placeholder twice. |
| Password-reset prose and a blank password placeholder were masked during the adaptive refactor. | Check instruction context and empty values. Add negative tests for both cases. |
| A pasted row with trimmed final tabs failed column validation. Multiline descriptions could split into extra records. | Remove table validation from the textarea. For file uploads, retain quote state across chunks and pad trailing blanks. Missing interior delimiters remain ambiguous. |
| Long descriptions were rejected or shortened by the old input limit and preview slice. | Remove those limits, keep complete masked values and flag wrapped or scrollable views. Export scope is still limited to processed rows. |
| Large imports could monopolize the interface. | Stream tables, yield to the browser and reduce the batch size from 50 to 25. Stop and resume preserve completed rows. |
| Direct file opening prevented fetching a sibling fixture. | Use the embedded synthetic copy for file URLs and the same-origin CSV when served. Keep both copies synchronized. |
| Malformed structured input could block the workflow. | Fall back to scanning the full document as text. An empty or unreadable file produces an explicit error. |

## Audit evidence

Historical local checks used 8,469 support tickets. Only aggregate results are included here. The original customer records and generated reports are excluded from the repository.

| Engine snapshot | Replacements | Observation |
| --- | ---: | --- |
| Initial full audit | 34,143 | The first 25 rows had looked clean. The full scan identified 24 high-confidence name misses and at least 83 rows with likely incorrect masks. |
| Context and numeric fixes | 34,153 | 230 descriptions changed. The previously flagged name and false-positive cases passed targeted rechecks. |
| Adaptive input handling | 34,156 | Three additional descriptions changed. One ID-like value, one username and one gender value were masked. The identifier may be technical. |

| Category | Initial | Context fixes | Adaptive |
| --- | ---: | ---: | ---: |
| Name | 8,496 | 8,603 | 8,603 |
| Email | 8,573 | 8,571 | 8,571 |
| Phone | 97 | 34 | 34 |
| Age | 8,469 | 8,469 | 8,469 |
| Gender | 8,469 | 8,469 | 8,470 |
| ZIP | 1 | 6 | 6 |
| Number | 36 | 0 | 1 |
| Token | 2 | 1 | 1 |
| Credential | — | — | 1 |
| Address | — | — | 0 |

The comparison used the same records in the same order and checked changed fields, blanks, known examples and residual patterns. There is no independently labeled ground truth. These counts measure behavior changes and cannot establish precision, recall or a guarantee of anonymity. The public regression suite uses synthetic inputs and does not reproduce the private corpus.

## Verification and maintenance

With a recent Node.js installation, run the following from the repository root.

```sh
node regression.test.js
node fixtures/verify.js
```

The suite checks exact output, structured fields, long descriptions, negative cases, unusual names, payment and phone patterns, independent inputs, URL parameters, credentials and nested JSON. A failed assertion exits with an error.

For a browser release check, use only synthetic inputs.

1. Run the built-in cases. Confirm nine records, one multiline cell, a zero-hit blank and a spreadsheet-safe formula export.
2. Upload a 27-record CSV and TSV with quoted newlines, doubled quotes and a missing trailing field. Check the padding note, the 25-row boundary, Stop, Next 25 and the cumulative report.
3. Paste uneven tab-separated text immediately afterward. Verify it runs in textarea mode. Check the JSON receipt and masked text against the complete display.
4. Try nested and malformed JSON, then TXT, LOG and MD with mock credentials. Check mode, fallback, totals and the final characters of each download.
5. Check narrow and wide layouts. Edit an approved ticket and verify that stale approval and receipt access are cleared.

## Privacy and remaining limits

- No application backend or analytics receives the ticket. Real data can remain in the DOM, browser session, extensions, clipboard or downloaded files. Downloads are unencrypted. The audit trail is in memory and can be lost or changed.
- Names, identifiers, postal formats, unusual encodings, social handles and ambiguous field labels can be missed or overmasked. Keyword severity can misinterpret negation. Review output before sharing.
- Prefer UTF-8 input with headers. A headerless upload can treat its first record as labels. Text fallback cannot recover the meaning of every malformed column. Whole-document scans and accumulated results use browser memory.
- CSV report cells that start with formula-like characters receive an apostrophe. This intentionally changes their spreadsheet representation. Wrapped previews keep the complete masked content.
- Keep real datasets, exports and credentials outside version control. Review staged paths before each push. Ignore rules do not protect already tracked files or arbitrary renamed copies.
