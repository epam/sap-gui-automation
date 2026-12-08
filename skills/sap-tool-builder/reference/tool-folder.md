# The tool folder (reference)

A tool is a **published, self-contained copy** of a verified project. The engine finds everything relative to itself, so the folder can be anywhere; the default place is `%USERPROFILE%\sap_tools\<tool name>\`. Do not use a folder that is synchronized to a cloud: `out\` contains SAP system data.

```
<tools root>\<tool name>\
    engine\                  copied from the project, unchanged
    content\                 the verified scripts; scenario.js with the TOOL block (PUBLISH_ID filled in)
    system_parameters\<SID>\ only the systems listed in TOOL.SYSTEMS
    in\                      input files written by the assistant (callId=...)
    out\                     run folders (result.json, input.txt, evidence) and tool_ledger.jsonl
    tool_manifest.json       a SHA-256 hash of every file in engine\, content\, system_parameters\
    publish_log.jsonl        one line per publishing: time, publish id, user, manifest hash, project
    README.txt               what the tool is and how to see what happened without an assistant
    verify.ps1               is the folder unchanged since publishing (exit 0 = yes)
    TOOL.md, SKILL.md        written by the builder (assistant instructions), not by the script
```

## What `scripts\publish_tool.ps1` does

1. Checks that the project has `engine\runner.js` (with `lib\tool.js`) and `content\scenario.js`, and tells RFC from GUI by the engine files.
2. Runs `runner.js /tool /validate` with a probe call (`callId=publish-check`) in the project. If the engine rejects the TOOL block or the project, **nothing is published** and the engine's message is printed.
3. Reads the tool name from that output and the allowed systems from `SYSTEMS` in the scenario.
4. Creates the tool folder (or, when it exists, deletes only `engine\`, `content\` and `system_parameters\` in it), copies `engine\`, `content\` and the `system_parameters\<SID>` folders of the allowed systems (other systems' folders are not copied and are named in the output).
5. Writes a new publish id (`yyyymmdd-hhmmss`) into `PUBLISH_ID` of the **published copy** only; the project is not touched.
6. Writes `tool_manifest.json`, appends to `publish_log.jsonl`, writes `README.txt`, copies `verify_tool.ps1` as `verify.ps1`.
7. Runs the same probe against the published copy. The last output line is `PUBLISHED <folder>`.

It refuses when the tool folder and the project are the same folder or inside each other. Exit code 0 = published, 1 = refused or failed. It never starts SAP and never reads `out\`.

## What the manifest is for

It records what was published, so a later `verify.ps1` can show that nothing in `engine\`, `content\` or `system_parameters\` was changed, added or removed since. It proves nothing against a deliberate change by someone who can also edit the manifest: it is a check for mistakes and a record, not a lock. File permissions are the lock, if one is needed.
