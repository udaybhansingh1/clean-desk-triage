# Verification log

The first Git publication reconstructs five development stages from earlier code and observed failures. The commits use publication-time dates. They are a reproducible walkthrough, not a contemporaneous development record. The first three stages use earlier rule sets and should only be exercised with synthetic data.

| Commit message | Check and expected result |
| --- | --- |
| `feat: initial triage UI + baseline redactor` | Check the three severity levels and email masking. The reconstructed baseline reproduces the date-to-phone false positive. |
| `fix: allowlist ISO dates/timestamps before phone masking` | Keep the date and timestamp readable while masking an adjacent phone number. |
| `fix: pad trailing blank columns in quote-aware parser` | Keep quoted tabs, escaped quotes and newlines in one cell. Restore two missing trailing fields and log the padding. |
| `refactor: decouple textarea redaction from CSV schema` | Accept a paste with mismatched column counts. Use each upload’s own labels, check inline text and preserve complete exports. |
| `test: add synthetic edge-case fixtures & QA notes` | Run the fixture check below. It exercises the current streaming parser and scanner together and confirms that the same text pasted into the textarea receives no padding. |

Run `node regression.test.js` from the repository root at each stage. On the final version also run `node fixtures/verify.js`.

## Reproduce the boundary case

The [sample](fixtures/edge-cases.sample.txt) is synthetic TSV stored as plain text. Its quoted description contains a tab, escaped quotes and an embedded newline. The header has 17 columns. The record supplies 15 values.

1. Paste the file contents into the textarea. Confirm that the date survives, the email and phone are masked, and no column-count error occurs. The text path does not infer private fields from headers.
2. Save a copy with a `.tsv` extension and upload that copy. Expect one logical record, two padded fields, and masks for the private columns as well as the description. The original `.txt` extension selects plain-text mode.
3. Paste an unrelated note. Its audit mode should be textarea. The previous upload must have no influence.

See the [engineering guide](README.md#failure-history-and-engineering-responses) for the wider failure history, historical measurements and remaining limitations.
