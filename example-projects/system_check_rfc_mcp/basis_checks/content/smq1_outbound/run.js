// content\smq1_outbound\run.js - SMQ1: are there outbound qRFC queues in error? Called by the engine as run(engine, params).
//   params                            the task's parameters { NAME: value } (declared in task.js; this task has none)
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), cell(table, i, col), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text), engine.say(text)  a note for the report, a line for the console;   engine.session  { sid, host, client, user, release }

var RULE = "FINDINGS when at least one queue is returned; OK when none; ERROR when the call fails.";
var ASSUMPTIONS_TEXT = "What counts as an error queue is decided by the function module (state and its age limit TIME_DIFF, default 00:30:00); it is not re-evaluated here. | Only queues of the logon client are selected (default CLIENT of the function module).";

// ---- the basis of the answer ----
// RULE (the VERDICT of task.js) and ASSUMPTIONS_TEXT (its ASSUMPTIONS) are written above by the assembler from task.js. The wrapper runs check(), puts the zone of the system
// clock behind the text of a status that has times, and hands the rule, the assumptions, the parameters in effect and the time basis over as the dataset "context", so the
// reader of the answer sees what was judged and by which limits.
function run(engine, params) {
    var ctx = { clock: null, extra: [] }, original = engine.result;
    engine.result = function (status, text) { original(status, status !== "ERROR" && ctx.clock ? text + " [times: " + ctx.clock.zone + "]" : text); };
    try { check(engine, params, ctx); } finally { engine.result = original; }
    emitContext(engine, params, ctx);
}

function emitContext(engine, params, ctx) {
    var rows = [{ ITEM: "Rule", VALUE: RULE }, { ITEM: "Assumptions and limits", VALUE: ASSUMPTIONS_TEXT }], k, i;
    for (k in params) { if (params.hasOwnProperty(k)) { rows.push({ ITEM: "Parameter " + k, VALUE: String(params[k]) }); } }
    rows.push({ ITEM: "Time basis", VALUE: ctx.clock ? ctx.clock.zone + "; system time at the run " + ctx.clock.stamp + (ctx.clock.raw !== "" ? "; RFCTZONE " + ctx.clock.raw : "") : "no system times in this result" });
    for (i = 0; i < ctx.extra.length; i++) { rows.push({ ITEM: ctx.extra[i][0], VALUE: ctx.extra[i][1] }); }
    engine.emit("context", rows, { expected: rows.length, examined: rows.length });
}
// ---- end of the basis of the answer ----

function check(engine, params, ctx) {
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
