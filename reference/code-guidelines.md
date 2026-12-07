# Code guidelines for task code (reference)

The logic must be visible from the code itself: where a function module is executed, why, what is checked and how the verdict is formed. There are no separate specification files. Machine-generated code is read by people (and by an LLM that may rewrite the task for another engine), so write it to be read.

1. **`task.js` declares, `run.js` does.** `task.js`: what the task is, its parameters, the function modules it may call (name, access), its datasets (columns with name, title, type, meaning), assumptions and limits, the result rule in words. `run.js`: only the steps.
2. **Header.** The first line of `run.js` states the question the task answers ("are there ABAP short dumps in the last DAYS days?"), followed by the list of what `engine` and `params` offer (copy it from the template).
3. **Numbered steps.** `run` reads top to bottom as `STEP 1`, `STEP 2` ... each with a one-line comment of what it does and why.
4. **A comment block before every `engine.call`:** the function module and why it is called; the inputs and how each one is derived (a parameter, the window of step 1, a result of a previous call); what is read (tables, fields); what each exception means (for example `NO_DATA_FOUND` = no data, not an error); limits (row caps, time zone).
5. **Rules in small named functions at the top**, each with a comment stating the rule and its assumption (`isProblem`), so every judgement is found in one place and it is visible whether it is inferred or verified. The same assumption goes into `ASSUMPTIONS` of `task.js`.
6. **Hand-over step.** Say what is handed over and what the engine verifies (rows equal rows returned; lines examined equal lines returned).
7. **The verdict is the last step:** the rule in a comment, then `engine.result` with a sentence that contains the numbers.
8. **Failures.** A failed call ends the task with `ERROR` and the reason. A named SAP exception that is a legitimate answer is handled explicitly and explained in a comment. Do not catch errors to hide them: the engine turns a swallowed error into `ERROR` anyway.
9. **No hidden work.** SAP is reached only through `engine.call`; output leaves only through `engine.emit`, `engine.result`, `engine.note`; values come from `params`. Never create a COM object, open a file or use the engine's globals (`RFC`, `fso`, `shell`) in a task. A value a person may want to change is a parameter in `task.js`, not a constant in the code.
10. **Names.** SAP names (tables, fields, function modules) in capitals exactly as SAP spells them; own variables in lower case; one task per folder; the folder name equals `TASK.ID`.
11. **Read an answer before the next call of the same function module.** Each call gets a fresh call object and the previous one is gone; reading it later fails with `ERROR`. In a loop over servers, queues or objects, process the answer inside the loop body (see the SM21 task).
12. **Long reads.** When only some columns are read (performance: reading every cell of a large table takes minutes), a comment says why, and `cell` is used instead of `rows`.
13. **Size.** Past about 100 lines, move parts into small helper functions above `run`.
14. **English only, ES3 JScript, ASCII.** No `let`, `const`, arrow functions, `JSON`, `Array.indexOf`, `String.trim`, trailing commas. Do not put system names, hosts, users or findings of the sandbox in the code or its comments.

## Shape of a step with a call

```js
    // STEP 2 - CALL /SDF/GET_DUMP_LOG: one row per short dump of the date range.
    //   inputs    DATE_FROM and DATE_TO from step 1
    //   reads     table ET_E2E_LOG (the dumps)
    //   exception NO_DATA_FOUND is the normal answer when there are no dumps, not an error
    r = engine.call("short dumps", "/SDF/GET_DUMP_LOG", { DATE_FROM: ymd(from), DATE_TO: ymd(now) });
    if (r.exception === "NO_DATA_FOUND") { engine.result("OK", "no short dumps in the window"); return; }
    if (!r.ok) { engine.result("ERROR", r.problem()); return; }
```

## Checklist before a task is delivered

- The header states the question; the steps are numbered; every call has its comment block.
- Every rule is a named function with its assumption, and the assumption is also in `ASSUMPTIONS`.
- Every dataset the code emits is declared in `task.js` with typed columns; every parameter the code reads is declared; every function module the code calls is declared with its access.
- An empty result and every named exception are handled and commented.
- The verdict sentence contains the numbers; `VERDICT` in `task.js` says the same in words.
- The task ran on the sandbox, the user saw the real result, and `/validate` is clean.
