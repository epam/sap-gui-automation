// content\smq1_outbound\run.js - SMQ1: are there outbound qRFC queues in error? Called by the engine as run(engine, params).
//   params                            the task's parameters { NAME: value } (declared in task.js; this task has none)
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), cell(table, i, col), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text), engine.say(text)  a note for the report, a line for the console;   engine.session  { sid, host, client, user, release }

function run(engine, params) {
    var r, rows, names = [], i;

    // STEP 1 - CALL TRFC_QOUT_GET_ERROR_QUEUES: the system's own list of outbound queues in error state.
    //   inputs    none: the defaults apply (client of the logon, age limit TIME_DIFF 00:30:00); what counts as "in error" is decided by the function module
    //   reads     table QTABLE, one row per queue (the table QSTATE with the LUW states is returned too and not used)
    r = engine.call("error queues", "TRFC_QOUT_GET_ERROR_QUEUES", {});
    if (!r.ok) { engine.result("ERROR", r.problem()); return; }
    rows = r.rows("QTABLE");

    // STEP 2 - hand over every row unchanged. The engine checks that the number of rows equals the number SAP returned.
    engine.emit("queues", rows, { source: r, table: "QTABLE" });

    // STEP 3 - the verdict. Rule: any queue in the answer is a finding. The summary names up to five queues.
    for (i = 0; i < rows.length && i < 5; i++) { names.push(rows[i].QNAME); }
    if (rows.length === 0) { engine.result("OK", "no queues in error"); }
    else { engine.result("FINDINGS", rows.length + " queue(s) in error: " + names.join(", ") + (rows.length > 5 ? ", ..." : "")); }
}
