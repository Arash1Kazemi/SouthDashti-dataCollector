# curated-v1 fixture

Exporter output for three placeholder records, shared with the training repo
(`South-Dashti-dialect/tests/fixtures/web_collector_v1/`). The Dashti fields are placeholders, not Dashti.

| Record | Contributor | Expected in training |
|---|---|---|
| `web-t1` statement, one up vote | consenting (`v1` → `train_publish`) | yes: translation examples |
| `web-t2` Q&A, one up vote, both turns by the same person | same | yes: exactly one Dashti conversation, user question then assistant answer, plus translation examples for `-q` and `-a` |
| `web-t3` statement | no recorded notice (empty `consent_scope`) | no |

`backend/src/modules/export/curated-fixture.spec.ts` fails when the exporter output changes.
Regenerate with `UPDATE_FIXTURES=1 npx jest curated-fixture` (in `backend/`), copy the three CSVs to the
training repo, and run its tests there before releasing a new exporter.
