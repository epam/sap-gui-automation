// content\instance_params\run.js - profile parameters of the running instance the logon runs on. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), value(name), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found

var RULE = "OK when the parameters are read; never FINDINGS (information only); ERROR when a call fails.";
var ASSUMPTIONS_TEXT = "The values are those of ONE application server: the one the RFC logon runs on. Other servers may have other values; they are not read. | This is the view of the running instance (PFL_GET_SERVER_PARAM_VALUES, the values as report RSPARAM lists them, variables replaced). It can differ from the profiles stored in the database (task rz10_profiles) when a profile was changed but the instance was not restarted. Whether a value changed dynamically in RZ11 after the start is shown here is not verified. | Values that differ between systems by nature (system id, host names, paths, instance number) are not filtered out.";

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
    var info, server, r, list, i, p, own, rows = [], set = 0;

    // STEP 1 - CALL RFC_SYSTEM_INFO: the name of the application server that answers (RFCSI_EXPORT-RFCDEST, e.g. host_SID_00), so every row says where it was read.
    info = engine.call("server name", "RFC_SYSTEM_INFO", {});
    if (!info.ok) { engine.result("ERROR", info.problem()); return; }
    server = info.field("RFCSI_EXPORT", "RFCDEST");

    // STEP 2 - CALL PFL_GET_SERVER_PARAM_VALUES: every profile parameter of this server, as the running instance reports them (the view of report RSPARAM).
    //   inputs    none
    //   reads     table SUBST_SRV_PARAM_TBL (variables replaced): PARAM_NAME, USER_VALUE / LONG_USER_VALUE (the profile value), DFL_VALUE (the default), STATUS.
    //             USUBST_SRV_PARAM_TBL has the same rows with the variables unreplaced; it is not used.
    //   exceptions AUTHORIZATION_MISSING (authorization of the logon user), CANT_GET_PARAMETER_VALUES
    r = engine.call("profile parameters", "PFL_GET_SERVER_PARAM_VALUES", {});
    if (!r.ok) { engine.result("ERROR", r.problem()); return; }
    list = r.rows("SUBST_SRV_PARAM_TBL");

    // STEP 3 - one row per parameter; VALUE is the profile value when the instance reports one, otherwise the default.
    for (i = 0; i < list.length; i++) {
        p = list[i];
        own = p.LONG_USER_VALUE !== "" ? p.LONG_USER_VALUE : p.USER_VALUE;
        if (own !== "") { set++; }
        rows.push({ SERVER: server, NAME: p.PARAM_NAME, VALUE: own !== "" ? own : p.DFL_VALUE, SOURCE: own !== "" ? "profile" : "default", PROFILE_VALUE: own, DEFAULT_VALUE: p.DFL_VALUE, STATUS: p.STATUS });
    }

    // STEP 4 - hand over the parameters and report. Information only: the status is OK.
    engine.emit("parameters", rows, { source: r, table: "SUBST_SRV_PARAM_TBL" });
    engine.result("OK", rows.length + " profile parameter(s) of server " + server + ", " + set + " of them set in a profile");
}
