# Tests and limitations

## How to reproduce the checks

Open the repository’s `index.html` in a modern browser. All examples below are synthetic. Use one input per run so the counts are easy to check.

- **Paste** means clear the ticket box, paste the input and click **Redact & Triage**. Compare **Masked Output**, the redacted pill and the **Audit Log**. To verify the export, choose **Download JSON Receipt** and inspect `masked`, `hits`, `mode`, `severity`, `approval` and `audit`.
- **Upload** means save the example as UTF-8 under the indicated extension, click **Upload file** and keep **All columns** for tables. Check the file panel’s audit summary and download the result. A later paste must still use textarea mode.

The observations below come from local Chrome checks and synthetic Node assertions. The expected behavior describes the intended result, including where the observed result falls short.

## 1. Pasted ticket and review

**Input** — Paste the following ticket.

```text
Contact Maya at maya@example.org or 202-555-0142. Login loop.
```

**Expected behavior** — Mask the contact name, email and phone. Suggest P2 for the login problem.

**Observed result** — Three hits and P2. The output was `Contact [NAME] at [EMAIL] or [PHONE]. Login loop.` The receipt stores the masked ticket. A new run starts Pending.

## 2. Pasted text with uneven columns

**Input** — Paste these lines, including the tabs. Repeat after uploading the file in case 3.

```text
name	email
Alex	a@example.org	extra
```

**Expected behavior** — Accept both lines without applying any uploaded header list.

**Observed result** — The email became `[EMAIL]`. The bare name and extra field remained. Textarea mode does not infer that Alex is a name from the header above it. Use a table upload for column-level masking.

## 3. Adaptive CSV upload

**Input** — Upload as `review.csv`. Keep the newline inside the quoted note.

```csv
ownerName,apiKey,note
Ada,demo,"HTTP 503
a@example.org"
```

**Expected behavior** — One data row. Infer the name and token columns from the file and scan the note.

**Observed result** — The report contained `[NAME]`, `[TOKEN]` and a single note containing `HTTP 503` followed by a newline and `[EMAIL]`. Changing the preview column restarts processing. Export retains all columns.

## 4. Adaptive TSV upload

**Input** — Upload as `review.tsv` using literal tabs between fields.

```text
ownerName	apiKey	note
Ada	demo	"HTTP 503
a@example.org"
```

**Expected behavior** — Apply the same rules as case 3 without requiring a customer-ticket schema.

**Observed result** — One logical row with the same three replacements as CSV. The audit mode is `csv` with a TSV format note.

## 5. Missing trailing tabs and quoted text

**Input** — Save a copy of [the synthetic sample](fixtures/edge-cases.sample.txt) with a `.tsv` extension and upload it. The file contains 17 headers, 15 supplied values, an embedded tab, escaped quotes and a multiline description.

**Expected behavior** — Preserve the quoted content and add two trailing empty fields.

**Observed result** — The fixture check produced 17 cells with two final blanks. The date and timestamp survived. The description’s name, email and phone were masked. The upload audit reports the number of padded columns. Missing delimiters in the middle of a row cannot be reconstructed reliably.

## 6. URL query secrets

**Input** — Paste as text. There is no need to visit the URL.

```text
https://example.org/path?token=demo&key=abc&session=xyz&auth=ok&page=2
```

**Expected behavior** — Replace four sensitive values while retaining names, separators and the page parameter.

**Observed result** — Four token hits. The masked URL appears below.

```text
https://example.org/path?token=[TOKEN]&key=[TOKEN]&session=[TOKEN]&auth=[TOKEN]&page=2
```

## 7. Authorization header

**Input** — Paste `Authorization: Bearer demo123`.

**Expected behavior** — Retain the scheme and replace only its value.

**Observed result** — `Authorization: Bearer [TOKEN]` with one token hit. The previous implementation masked Bearer a second time. Reprocessing this output leaves the placeholder intact.

## 8. Ordinary keywords and explicit assignments

| Input to paste | Expected behavior | Observed result / nuance |
| --- | --- | --- |
| `The API key is important. Press the key to continue.` | Preserve prose. | Unchanged, zero hits. |
| `api_key=demo token=xyz` | Mask both assigned values. | `api_key=[TOKEN] token=[TOKEN]`, two hits. |

A table column explicitly named `key` still signals a sensitive field. In prose the same word is insufficient on its own.

## 9. Unlabelled payment-like numbers

Paste each line separately. These synthetic check-digit examples exercise every supported length. The intended output for each is exactly one `[NUMBER]` with no trailing digits.

| Digits | Input | Expected behavior | Observed result |
| --- | --- | --- | --- |
| 13 | `4111-1111-1111-9` | Mask the complete value. | `[NUMBER]`, one hit. |
| 14 | `4111 1111 1111 14` | Mask the complete value. | `[NUMBER]`, one hit. |
| 15 | `4111-1111-1111-116` | Mask the complete value. | `[NUMBER]`, one hit. |
| 16 | `4111 1111 1111 1111` | Mask the complete value. | `[NUMBER]`, one hit. |
| 17 | `4111-1111-1111-1111-3` | Mask the complete value. | `[NUMBER]`, one hit. |
| 18 | `4111 1111 1111 1111 18` | Mask the complete value. | `[NUMBER]`, one hit. |
| 19 | `4111-1111-1111-1111-110` | Mask the complete value. | `[NUMBER]`, one hit. |

## 10. Four-group fallback

**Input** — Paste `hey 4543 5643 2345 4444`.

**Expected behavior** — Mask the complete four-by-four sequence even though its Luhn checksum fails.

**Observed result** — `hey [NUMBER]`. This deliberate fallback favors privacy. A harmless identifier with the same grouping can also be masked.

## 11. Invalid checksum outside the fallback

**Input** — Paste `3782 822463 10006`.

**Expected behavior** — Leave this unlabelled, invalid-checksum example alone.

**Observed result** — Unchanged, zero hits. Explicit payment or account labels can trigger different rules. Luhn checks digit consistency and cannot establish ownership or account validity.

## 12–15. Allowlist controls

Paste each input separately. Check that the literal text is present in the result and the phone count is zero.

| Case | Input | Expected behavior | Observed result |
| --- | --- | --- | --- |
| 12. ISO date | `2021-03-22` | Preserve the date. | Unchanged, zero hits. |
| 13. Timestamp | `2021-03-22 12:34:56` | Preserve date, space and time. | Unchanged, zero hits. |
| 14. HTTP status | `HTTP 503` | Keep the status readable. | Unchanged, zero hits. |
| 15. Version | `v2.4.1` | Preserve version punctuation. | Unchanged, zero hits. |

## 16. Malformed or garbled paste

### 16a. Over-matching across a missing separator

**Input** — Paste `token=demo|keep=this`.

**Expected behavior** — If the pipe separates fields, only the secret should be hidden.

**Observed result** — `token=[TOKEN]`. The matcher consumed the adjacent field. This is apparent clipping caused by an overly broad match. The lost text will also be absent from the masked receipt.

### 16b. Incomplete quoted credential

**Input** — Paste `password="broken value with spaces` with no closing quote.

**Expected behavior** — A reviewer would want the credential concealed.

**Observed result** — The text remained visible with zero hits. Repair the quoting or remove the sensitive value manually before sharing. A zero count is insufficient evidence of safety.

## 17. Long output and batch boundaries

**Input** — Paste a long synthetic note ending in `the_end a@example.org`. For a file check, upload 27 synthetic rows based on case 3.

**Expected behavior** — Preserve the end of the note and provide an explicit way to process the remaining rows.

**Observed result** — Chrome retained the final marker and masked email in the download. The wrap warning describes the display. It does not imply that the exported string was sliced. The table initially processed 25 records. **Next 25** completed the remaining two. A download taken before completion includes only processed rows.

## 18. Structured and plain-text files

| Input to upload | Expected behavior | Observed result / nuance |
| --- | --- | --- |
| `sample.json` containing `{"inner":[{"address":"test","phone":"555","body":"a@example.org"}]}` | Use nested labels and scan the body. | Values became `[ADDRESS]`, `[PHONE]` and `[EMAIL]`. |
| `broken.json` containing `{"password":"abc"` | Fall back without losing the input. | Text mode reported invalid JSON and masked the quoted password. Schema protection was unavailable. |
| `broken.csv` containing a header `Name,Data` and the next line `"oops,test@example.org` | Retain the malformed record for review. | Text fallback kept the first fragment and masked the email. |
| `sample.txt`, `sample.log` and `sample.md`, each containing `password=xyz` | Treat content as plain text. | Each download contained `password=[CREDENTIAL]`. |

## Limitations & Scope Boundary

**Context determines sensitivity.** A token-shaped value might be a session credential or a public reference. A person’s name may also be a product name. Whether an identifier is safe depends on who can link it to other records and which fields the recipient needs. The severity classifier uses keywords and can misread negation.

**Static rules have diminishing returns.** Delimiters, encodings, languages, quoting and damaged input can combine in arbitrarily many ways. Broadening a pattern can catch more secrets while destroying useful neighboring text. Narrowing it can expose a malformed value. Cases 16a and 16b demonstrate both directions. A regression suite protects known examples. It cannot certify de-identification.

**Define the downstream JSON consumer contract first.** Agree on required fields, types, permitted values, null handling, useful context and which identifiers must never leave the source. For example, a routing service may need only severity and category counts. Omit ticket text entirely when that consumer does not need it. Independently validate outgoing JSON against the agreed schema.

**Production controls.** Combine field-level rules with named entity recognition (NER) and contextual detectors evaluated on representative, labeled examples. Measure misses and false positives separately by category. Route uncertain or malformed records through human review before release. Require approval at the export boundary when the contract demands it. The current app records a decision but permits downloads in every state. Its audit log is in memory, and downloaded files are unencrypted.
