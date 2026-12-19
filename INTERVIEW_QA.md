# Interview QA

- **What broke first?** The phone rule swallowed dates such as `2021-03-22`. Trimming two trailing tabs turned a 17-column row into 15 values. Pasted text also went through schema checks meant for structured files.
- **How did I verify it?** I used synthetic cases and a local slice of a public Kaggle support-ticket dataset, then checked all 8,469 records locally. The raw dataset stays out of Git. The [verification log](QA_LOG.md) describes the repeatable checks.
- **What changed?** I protected dates before scanning for phone numbers, added quote-aware parsing and trailing-field padding, and separated the textarea from file schemas. Both paths share the same content scanner.
- **What comes next?** Expand coverage for schema-less inputs, nested JSON and unusual log formats, then review privacy and hosting before a live deployment.
