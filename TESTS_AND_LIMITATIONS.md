# Tests and limitations

Open `index.html` and start with case 1. Each **Paste** example goes into the ticket box. Click **Redact & Triage**, then compare **Masked Output** and the **Audit Log**. Clear the box between cases. For **Upload** examples, save the block as UTF-8 text with the specified extension and choose **Upload file**.

These examples recreate the original test runs. The billing sample, dummy token, card-like number, dates and broken wording are intentional. The dataset row uses a fictional identity. Example-domain emails and test phone numbers replace contact details where needed. The tabs and broken link are part of the tests. Use fake data only.

## 1. Billing outage

**Paste** the original demo ticket.

```text
Checkout is down for all customers. Every payment attempt returns a 503 error.
Contact Maya at maya@example.com or +1 (202) 555-0142.
API key: sk_test_7f9aX2pQ84mN
Account ID: 837491026451
```

**Expected** — Hide the five sensitive values and keep the error code. The outage affects everyone, so the suggested priority should be P1.

**Observed** — Five replacements and P1. Here is the masked ticket.

```text
Checkout is down for all customers. Every payment attempt returns a 503 error.
Contact [NAME] at [EMAIL] or [PHONE].
API key: [TOKEN]
Account ID: [NUMBER]
```

Choose **Approved**, then **Download JSON Receipt**. Compare `masked` with the output above. Check `mode`, `severity`, `approval`, `hits` and `audit`. Edit the input and confirm that the old decision clears. Run it again to start a new review in Pending.

## 2. One ticket, two inputs

Copy this entire block, including the header. It recreates a row copied from a 17-column spreadsheet. The final two empty fields are missing. The description spans several lines.

```text
Ticket ID	Customer Name	Customer Email	Customer Age	Customer Gender	Product Purchased	Date of Purchase	Ticket Type	Ticket Subject	Ticket Description	Ticket Status	Resolution	Ticket Priority	Ticket Channel	First Response Time	Time to Resolution	Customer Satisfaction Rating
1	Maya Example	maya@example.org	32	Other	GoPro Hero	2021-03-22	Technical issue	Product setup	"I'm having an issue with the {product_purchased}. Please assist.
Your billing zip code is: 71701. Phone is 2025550142
We appreciate that you have requested a website address.
Please double check your email address. I've tried troubleshooting steps mentioned in the user manual, but the issue persists.
"	Pending Customer Response		Critical	Social media	2023-06-01 12:15:36
```

### A. Paste the block directly

**Expected** — Run a content scan without rejecting the uneven row.

**Observed** — Three hits. The email, ZIP and phone became `[EMAIL]`, `[ZIP]` and `[PHONE]`. The name, age and gender remained visible. The text box does not use the first line as column labels.

### B. Upload the same block as `ticket.tsv`

**Expected** — Keep the description in one cell. Restore the two missing trailing fields. Use the headers to mask the customer details.

**Observed** — One data row, six replacements and two padded cells. The extra masks were `[NAME]`, `[AGE]` and `[GENDER]`. The blank Resolution stayed blank. Both `2021-03-22` and `2023-06-01 12:15:36` survived.

Check the file audit for `Padded 2 trailing empty column(s).` If your editor replaces tabs with spaces, try the [smaller fixture](fixtures/edge-cases.sample.txt) saved as `.tsv`. Padding can restore missing values at the end. It cannot tell which separator was lost in the middle.

## 3. A different CSV layout

**Upload** as `review.csv`. Keep the line break inside the quotes.

```text
ownerName,apiKey,note
Ada,demo,"HTTP 503
a@example.org"
```

**Expected** — Use this file’s headers. Scan the note even though its name gives no hint that it contains an email.

**Observed** — One row. The first two fields became `[NAME]` and `[TOKEN]`. The note kept `HTTP 503` and the newline, followed by `[EMAIL]`.

## 4. The same layout with tabs

**Upload** as `review.tsv`.

```text
ownerName	apiKey	note
Ada	demo	"HTTP 503
a@example.org"
```

**Expected and observed** — The same three masks as case 3. The audit shows `csv` mode and identifies TSV. The format changes how the file is read, not what the values mean.

Now paste this into the ticket box.

```text
name	email
Alex	a@example.org	extra
```

**Expected and observed** — No column-count error. Only the email is masked. The prior upload has no effect on this paste.

## 5. Secrets inside a link

**Paste** each URL separately as text. There is no need to open the links.

```text
https://app.example.com/invite?token=abc123
```

**Expected and observed** — One token hit. The first link becomes `https://app.example.com/invite?token=[TOKEN]`.

```text
https://example.org/path?token=demo&key=abc&session=xyz&auth=ok&page=2
```

**Expected and observed** — Four hits. The parameter names and page number survive.

```text
https://example.org/path?token=[TOKEN]&key=[TOKEN]&session=[TOKEN]&auth=[TOKEN]&page=2
```

## 6. Bearer headers and ordinary words

**Paste** the original header.

```text
Authorization: Bearer xyz
```

**Expected and observed** — `Authorization: Bearer [TOKEN]` with one hit. An earlier rule also masked the word `Bearer`. That made it harder to tell which authentication method the ticket described.

Try these two controls separately.

| Input | Expected | Observed |
| --- | --- | --- |
| `The API key is important. Press the key to continue.` | Leave ordinary prose alone. | Unchanged, zero hits. |
| `api_key=demo token=xyz` | Mask both assigned values. | `api_key=[TOKEN] token=[TOKEN]` |

## 7. A number with and without a label

**Paste** each line in a separate run.

```text
hey 4543 5643 2345 4444
card 4543 5643 2345 4444
```

**Expected and observed** — The first returns `hey [NUMBER]` and the second returns `card [NUMBER]`. An earlier version missed the first one.

This example fails the **Luhn checksum**, a calculation that can catch digit errors. The app also masks four groups of four digits because a mistyped card number can still be sensitive. This fallback can hide a harmless reference number too.

## 8. Card lengths and incomplete masks

Paste each value separately. Check the last few digits carefully. A previous bug masked the first 16 digits and left the rest visible.

| Digits | Input | Expected | Observed |
| --- | --- | --- | --- |
| 13 | `4111-1111-1111-9` | Mask all digits. | `[NUMBER]`, one hit. |
| 14 | `4111 1111 1111 14` | Mask all digits. | `[NUMBER]`, one hit. |
| 15 | `4111-1111-1111-116` | Mask all digits. | `[NUMBER]`, one hit. |
| 16 | `4111 1111 1111 1111` | Mask all digits. | `[NUMBER]`, one hit. |
| 17 | `4111-1111-1111-1111-3` | Mask all digits. | `[NUMBER]`, one hit. |
| 18 | `4111 1111 1111 1111 18` | Mask all digits. | `[NUMBER]`, one hit. |
| 19 | `4111-1111-1111-1111-110` | Mask all digits. | `[NUMBER]`, one hit. |

**Negative control** — Paste `3782 822463 10006`. It fails the checksum and falls outside the four-group fallback. It remained visible as expected. Passing Luhn does not prove that a card exists.

## 9. Dates, error codes and versions

**Paste** this allowlist check.

```text
Confirm 2021-03-22 and 2023-06-01 12:15:36, HTTP 503, 500, 404, v2.4.1, order 10492 and 99.5% stay intact.
```

**Expected and observed** — Zero hits. The ISO date, timestamp, HTTP codes, version, order number and percentage all stayed readable. The allowlist protects details that help someone diagnose the problem.

## 10. A broken link next to a list of field names

**Paste** this block exactly as written. The repeated URL and clipped words are intentional.

```text
https://app.example.com/invite?token=abc123](https://app.example.com/invite?token=abc123
Authorization: Bearer xyz tomatically. For CSV/TSV, adapt to that file's own headers (masking any column whose name clearly signals PII like name/email/phone/age/gender/address/ssn/token/key, while still scanning all cells for inline PII/secrets). For JSON/TXT/LOG/MD, parse safely (or fall back to raw text) without requiri
```

**Expected** — Hide the two URL values and the Bearer value. Keep the rest readable.

**Observed** — The hit count was three, but the matches were wrong. The scanner treated the two joined URLs as one value. It then mistook the word `key` after `/token/` for a secret. The Bearer line kept the correct label.

```text
https://app.example.com/invite?token=[TOKEN]
Authorization: Bearer [TOKEN] tomatically. For CSV/TSV, adapt to that file's own headers (masking any column whose name clearly signals PII like name/email/phone/age/gender/address/ssn/token/[TOKEN], while still scanning all cells for inline PII/secrets). For JSON/TXT/LOG/MD, parse safely (or fall back to raw text) without requiri
```

This is why a matching count alone cannot prove a test passed.

## 11. The mixed paste

**Paste** the entire block at once. It combines the outage, broken link, unlabelled card, partial header and stray contact details from the original stress test.

```text
Checkout is down for all customers. Every payment attempt returns a 503 error.
Contact Maya at maya@example.com or +1 (202) 555-0142.
API key: sk_test_7f9aX2pQ84mN
Account ID: 837491026451
https://app.example.com/invite?token=abc123](https://app.example.com/invite?token=abc123
hey 4543 5643 2345 4444 ization: bearer xyz tomatically. For CSV/TSV, adapt to that file's own 2025550143 heaPII/secrets). For JSON/TXT/LOG/MD, parse safely (or fall sd fh@example.org back to raw text) without requiri 2025550144 Confirm 2021-03-22 and v2.4.1 stay intact
```

**Expected** — Keep the outage, error code, date and version readable. Remove sensitive values without losing surrounding text.

**Observed** — P1 and 11 hits. The audit counted one name, two emails, three phones, three tokens and two numbers. The joined URL still lost its second half. Compare the actual result below.

```text
Checkout is down for all customers. Every payment attempt returns a 503 error.
Contact [NAME] at [EMAIL] or [PHONE].
API key: [TOKEN]
Account ID: [NUMBER]
https://app.example.com/invite?token=[TOKEN]
hey [NUMBER] ization: bearer [TOKEN] tomatically. For CSV/TSV, adapt to that file's own [PHONE] heaPII/secrets). For JSON/TXT/LOG/MD, parse safely (or fall sd [EMAIL] back to raw text) without requiri [PHONE] Confirm 2021-03-22 and v2.4.1 stay intact
```

## 12. Two failure modes to watch for

**Paste** each example separately.

```text
token=demo|keep=this
```

**Expected** — Keep the field after the pipe. **Observed** — `token=[TOKEN]`. The match swallowed the next field. This is over-matching, so the missing text is also absent from the receipt.

```text
password="broken value with spaces
```

**Expected** — Conceal the password. **Observed** — The missing closing quote left the value visible with zero hits. Correct the input and check it again before sharing.

## 13. JSON and text files

Save each input as a separate file and upload it.

| Filename | Input | Expected | Observed |
| --- | --- | --- | --- |
| `sample.json` | `{"inner":[{"address":"test","phone":"555","body":"a@example.org"}]}` | Check nested fields and scan the body. | `[ADDRESS]`, `[PHONE]`, `[EMAIL]` |
| `broken.json` | `{"password":"abc"` | Fall back to text. | The audit flagged invalid JSON. The quoted password became `[CREDENTIAL]`. |
| `sample.txt`, `sample.log`, `sample.md` | `password=xyz` | Scan the text directly. | Each download contained `password=[CREDENTIAL]`. |

For a broken CSV, upload the following as `broken.csv`.

```text
Name,Data
"oops,test@example.org
```

**Expected and observed** — The app scanned the file as plain text and masked the email. A fallback loses the extra protection that a valid header would provide.

## 14. Long output and batches

**Input** — Paste a long note ending with `the_end a@example.org`. For the table check, make 27 copies of the data row in case 3 under one header.

**Expected and observed** — The text download ends with `the_end [EMAIL]`. A wrapped display can still contain the full result. This differs from the lost text in case 12.

The table stops at 25 rows. **Next 25** processes the last two. A report saved before that point contains only the rows already processed. Changing the preview column restarts the run. The report includes all columns.

## Limitations & Scope Boundary

**Context changes what counts as sensitive.** A reference number might be public in one system and identify a customer in another. A name can also be a product. A false positive hides useful information. A false negative exposes information that should have been private.

**More rules eventually give smaller gains.** Regular expressions (regex) work well for predictable patterns. People can paste broken links, mix languages, omit quotes or join fields in countless ways. A broader rule may catch one missed secret and erase the next field. A narrower rule may do the opposite. Cases 10–12 show both risks.

**Start with the downstream JSON consumer contract.** Decide what the receiving system needs, which fields it accepts and what must never leave the source. If a routing system needs only the priority, leave the ticket text out of its receipt. Validate the outgoing JSON against that agreed schema.

For production, combine schema rules with contextual detectors such as named entity recognition (NER), which can identify names and places in sentences. Test on labeled examples and measure misses and false alarms separately. Require human-in-the-loop review for uncertain cases when the workflow calls for it.

This demo records a review decision but permits export in every state. The audit log lives in memory. Downloads are unencrypted. A clean-looking result is not a privacy guarantee.
