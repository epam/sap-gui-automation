// content\{{TASK_ID}}\run.js - {{the question the task answers, for example: are there ABAP short dumps in the last DAYS days?}} Called by the engine as run(engine, params).
//   params                            the task's parameters { NAME: value } (declared in task.js)
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), cell(table, i, col), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text), engine.say(text)  a note for the report, a line for the console;   engine.session  { sid, host, client, user, release }

// RULE: {{state the judgement in one sentence and its assumption}}. Inferred from samples / verified against {{...}}.
// function isProblem(row) { ... }

function run(engine, params) {
    var r, rows;

    // STEP 1 - {{values derived from the parameters (a window, a filter) and why}}.

    // STEP 2 - CALL {{FUNCTION_MODULE}}: {{why this call}}.
    //   inputs    {{each input and how it is derived: a parameter, step 1, a previous call}}
    //   reads     {{tables and fields that are used}}
    //   exception {{what each named exception means, for example NO_DATA_FOUND = no data, not an error}}
    //   limit     {{row caps, time zone, anything that can silently cut the result}}
    r = engine.call("{{label}}", "{{FUNCTION_MODULE}}", { {{INPUT}}: {{value}} });
    if (!r.ok) { engine.result("ERROR", r.problem()); return; }
    rows = r.rows("{{TABLE}}");

    // STEP 3 - hand over the rows. The engine checks that the number of rows equals the number SAP returned.
    engine.emit("{{dataset}}", rows, { source: r, table: "{{TABLE}}" });

    // STEP 4 - the verdict. Rule: {{the rule from task.js VERDICT}}.
    if (rows.length === 0) { engine.result("OK", "{{nothing found}}"); }
    else { engine.result("FINDINGS", rows.length + " {{things}} found"); }
}
