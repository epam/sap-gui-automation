# Triage experience log (an example, not a rule)

What was seen while building the example steps for one post-copy checklist: standard Basis transactions, English SAP GUI, one release. Screens differ by release and customizing, and the user may know a transaction is easier or harder than listed here. Use it as a hint for the first guess of the A / B / C classes (`reference/recording-to-scripts.md`, "Triage"), never as a verdict. Verify every transaction on the sandbox.

| Class | Seen so far | Example in `examples\content` |
|---|---|---|
| A: result on screen on open, no steps | SM28, SM50, SM51, SICK, SLICENSE, RZ03, RZ04, RZ12, SMLG, SM61, SCC4, SCOT, SOST, AL11, BD54, ST03N | `sm28`, `sm50`, `sick` |
| B: one selection screen + Execute | SM12, SM13, SM21, SM37, SM58, SMQ1, SMQ2, ST22, SPAD, SE16 (table name + 2 keys) | `sm12`, `sm13`, `sm58`, `sm37`, `se16`, `smq1`, `st22` |
| Read-only menu action (works, but needs the menu path from a dump or recording) | SP12 (Consistency check), RZ10 (Check all profiles), System > Status (popup chain) | `sp12` |
| C: harder, the user decides (read-only attempt, recording, evidence only, manual) | STMS, STRUST, SECSTORE, SE80, SE06, DBACOCKPIT, SAML2 | `strust` (tree status read from node tooltips) |

Corrections found later, on the same checklist:

- SECSTORE was first treated as "the result is on the start screen". Its real check is the entry check behind the Execute button of the Check Entries tab; the start screen shows only an overall status.
- STRUST's start screen hides the instance entries below collapsed folders, and the status of each node (green square, red cross) is only a tooltip: the step must expand the folders, and the dump has to read the node tooltips (engine 2.10).
- SM51 is class A for evidence, and also the source of the instance list that RZ12 is judged against.

Selection screens are often pre-filled per user: SM13 came with user and client set, and similar transactions differ (SMQ1 has a destination field, SMQ2 has not). Read the defaults and field names from the dump, not from this table.
