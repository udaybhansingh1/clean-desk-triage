# Clean Desk Triage

## Overview

Clean Desk Triage masks sensitive details in support tickets, suggests a severity and records a human decision. Open [index.html](index.html) in a modern browser and try **Billing Outage**, **Login Loop** or **Refund Dispute**. The samples are fictional. Processing runs in the browser without a backend, build step or external API.

## Architecture

**Ingest → source-adaptive redaction → severity and review → JSON receipt**

1. **Ingest.** Paste a ticket or upload CSV, TSV, JSON, TXT, LOG or Markdown. [csv.js](csv.js) streams tables in batches of 25 and keeps quoted multiline fields together.
2. **Redact.** [triage.js](triage.js) scans pasted text independently of uploads. For structured files, it uses field labels and checks other values for inline PII and secrets.
3. **Review.** [app.js](app.js) assigns P1, P2 or P3 from the masked ticket. Review the matches, then choose Pending, Approved or Rejected. Editing the ticket resets the decision.
4. **Export.** The ticket receipt contains masked text, category counts, severity, the review decision and timestamped events. File scans have a separate export. CSV reports include all processed batches.

<a id="failure-history-and-engineering-responses"></a>
## Verification & Limitations

Run these synthetic checks from the repository root with Node.js 22 or later.

```sh
node regression.test.js
node fixtures/verify.js
```

See [Tests and limitations](TESTS_AND_LIMITATIONS.md) for browser inputs, expected outputs and observed failures. The [QA log](QA_LOG.md) traces the initial bug fixes. The [interview summary](INTERVIEW_QA.md) gives a one-minute walkthrough.

**Review before sharing.** Malformed inputs can expose secrets or hide nearby text. Downloads are unencrypted, and approval does not block export. Keep raw datasets and real credentials out of this repository.

## Live Demo

Local use is available through `index.html`. GitHub Pages was disabled at the v1.0 documentation check. No Vercel deployment was verified.
