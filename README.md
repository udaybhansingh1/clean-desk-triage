# Clean Desk Triage

A customer reports that checkout is down. The support team needs the error code and the impact. It rarely needs the customer’s phone number or API key.

Clean Desk Triage masks personally identifiable information (PII) and secrets, suggests a priority, and records a reviewer’s decision. It runs in your browser. Ticket text and uploaded files stay on your device.

## Try it in a minute

Open `index.html` in a modern browser. Choose **Billing Outage**, then **Redact & Triage**. You should see **P1 · Critical** and **5 redacted**. Here’s one line before and after.

```text
Contact Maya at maya@example.com or +1 (202) 555-0142.
Contact [NAME] at [EMAIL] or [PHONE].
```

The error code `503` stays readable. Check the **Audit Log**, choose **Pending**, **Approved** or **Rejected**, then download the JSON receipt.

**Using a spreadsheet?** Upload it as CSV or TSV. Pasting a row only checks the text. Uploading also tells the app which values are names, ages or other sensitive fields. [Try both with the same ticket](TESTS_AND_LIMITATIONS.md#2-one-ticket-two-inputs).

## How it works

| Step | What happens |
| --- | --- |
| Ingest | Paste text or open a CSV, TSV, JSON, TXT, LOG or Markdown file. Tables run in batches of 25. |
| Redact | **Schema-adaptive parsing** uses the uploaded file’s own field names. **Deterministic redaction** applies the same rules to the same input in the same mode. |
| Review | The app checks the masked ticket for signs of urgency. A **human-in-the-loop** review lets you check the suggested priority and record a decision. |
| Export | The JSON receipt includes the masked ticket, hit counts, severity, decision and audit log. Files have a separate download. A table export covers the rows processed so far. |

## Technology choices

HTML and CSS keep the layout responsive. Plain JavaScript handles the rules and file parsing without a server or build step. Node.js runs the same redaction engine in the regression tests.

## Verification and limitations

An earlier local audit covered **8,469 support tickets**. It exposed missed names and false positives that the first 25 rows missed. The raw dataset stays out of Git. [Read the QA log](QA_LOG.md) for the results and [engineering decisions](ENGINEERING_DECISIONS.md) for the trade-offs.

[Copy the test inputs and compare results](TESTS_AND_LIMITATIONS.md), or run both checks from the repository root with Node.js 22 or later.

```sh
node regression.test.js
node fixtures/verify.js
```

**Review before sharing.** A broken quote can leave a password visible. Approval is recorded, but it does not block downloads. Exported files are unencrypted.

## Live demo

[Open Clean Desk Triage on GitHub Pages](https://udaybhansingh1.github.io/clean-desk-triage/) and try **Billing Outage** with the built-in sample data.

To use it offline, download or clone the repository and open `index.html` locally. No installation is needed.
