# recordings - SAP GUI script recordings (input only)

This folder holds the files saved by the SAP GUI script recorder (Alt+F12 -> Script Recording and Playback -> record -> save as .js). They are the **input** from which the steps in `content\` are built. They are never run and never edited: if a flow changes, record it again and add the new file.

## Rules

- One flow per file. Name it `<transaction-or-topic>_<what it does>.js`, for example `<tcode>_<purpose>.js`.
- No logon and no passwords in a recording. If one contains them, delete that part and write a note below.
- A recording contains the values typed during recording (dates, users, object names, trial steps). Those values and steps are not copied into the scripts: the scripts keep the technique and take values from parameters and the system parameters.
- A recording is project material, not evidence: keep it out of `out\`. It may name objects of the system it was recorded on, so share it only with people who may see that system.

## Index

Keep one line per recording. Update it when a script is built from it.

| File | Recorded on (system) | Flow | Step(s) built from it | Dropped as noise |
|---|---|---|---|---|
| `{{FILE}}` | `{{SYSTEM}}` | `{{what the flow does}}` | `{{content\<step> or "not built yet"}}` | `{{trial steps, repeated steps, other transactions}}` |
