# Engineering decisions

## Why I built this

I wanted a support agent to be able to share a useful bug report without copying a customer’s personal details into another system. The hard part was deciding which details to keep. A phone number and a purchase date can both look like strings of digits. Losing the date can make the ticket harder to investigate.

## Why run it in the browser?

I wanted people to try the tool without creating an account or sending a ticket to a server. HTML, CSS and JavaScript let the app run directly from `index.html`. The browser reads local files and creates the downloads. Node.js is only needed for automated tests.

That choice has a cost. The review history lives in memory. Large documents and accumulated results use the browser’s memory. Anyone who needs a durable, tamper-resistant audit log will need a separate storage and access policy.

## Why use different rules for a paste and a file?

A paste might contain half a log line, a broken link or a row copied without its last two tabs. Rejecting it because it did not match a spreadsheet made the tool harder to use.

I separated the input paths. The text box checks the content directly. **Schema-adaptive parsing** lets an uploaded table or JSON document supply its own field names. A field called `Customer Age` tells the app what `32` means. A bare `32` in a message could mean almost anything.

[Run the same ticket both ways](TESTS_AND_LIMITATIONS.md#2-one-ticket-two-inputs). You can see exactly why the upload masks three more values.

## Why start with deterministic redaction?

I can reproduce a mistake with a short example, change one rule and keep the example as a regression test. The rules use regular expressions (regex), nearby labels and a few additional checks.

| Decision | Benefit | Trade-off |
| --- | --- | --- |
| Protect dates, timestamps and versions with an allowlist | The agent keeps useful technical details. | An identifier formatted like a date can slip through. |
| Use the Luhn checksum for card-like numbers | It helps distinguish plausible card numbers from unrelated digits. | A checksum cannot establish whether a card exists. |
| Also mask four groups of four digits | A mistyped card number still gets protection. | An unrelated reference number can be hidden too. |
| Keep `Bearer` and mask its value | The authentication method stays visible for troubleshooting. | Broken links and missing separators still confuse the scanner. |
| Show a human review decision | Reviewers can flag a poor result and record their judgment. | A decision in the interface does not enforce an export policy. |

## How I checked the results

I started with small examples, then reviewed the first 25 rows of a public Kaggle dataset. The larger check covered all 8,469 rows. I compared which fields changed and looked for both **false positives** (safe text hidden) and **false negatives** (sensitive text left visible). [The QA log](QA_LOG.md) records what that comparison can and cannot prove.

## What I would define before production

First I would ask who reads the JSON receipt and what decision they make. A routing service may need only priority and category. In that case, leaving the ticket text out of the receipt removes an entire source of risk.

For a system that really needs the text, I would agree on a JSON schema, evaluate contextual detectors on labeled examples, and require human review for uncertain cases. I would test the failure modes against that specific workflow before expanding the rules.
