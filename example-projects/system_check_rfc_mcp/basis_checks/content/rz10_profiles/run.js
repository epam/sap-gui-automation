// content\rz10_profiles\run.js - RZ10: profiles stored in the database and the parameters written in them. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), value(name), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found

var RULE = "OK when the profiles are read; never FINDINGS (information only); ERROR when a call fails.";
var ASSUMPTIONS_TEXT = "This is the database copy of the profiles that RZ10 maintains, newest version each. It can differ from the profile files on the servers (not imported, or changed on the file system) and from the values a running instance uses (not restarted, changed dynamically in RZ11); neither is checked here. | All profiles of type D and I stored in the database are listed, also those of servers that no longer exist; whether a server is active is not checked. Start profiles are not read. | A row of the profile content with a parameter name is a parameter; rows without one are comments (the change history RZ10 writes) and are skipped (inferred from a sample, not documented). | Only what is written in a profile is listed: a parameter at its kernel default does not appear. The values in effect of the logon server are in the task instance_params.";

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
    var types = ["D", "I"], heads = [], r, list, i, k, h, lines, n, profiles = [], rows = [], returned = 0, examined = 0, servers = {}, serverCount = 0;

    // STEP 1 - CALL PFL_GET_PROFILE_LIST once per profile type: D the default profile, I the instance profiles (S is refused by the function module on the sandbox).
    //   inputs    PROFILE_TYPE
    //   reads     table PROFILE_HEADER_TBL: one header per profile (name, newest version, text, server, file, last change)
    //   exceptions NO_PROFILE_FOUND (none of this type: an empty list), AUTHORIZATION_MISSING, INVALID_PROFILE_TYPE
    for (k = 0; k < types.length; k++) {
        r = engine.call("profile list " + types[k], "PFL_GET_PROFILE_LIST", { PROFILE_TYPE: types[k] });
        if (!r.ok && r.exception === "NO_PROFILE_FOUND") { continue; }
        if (!r.ok) { engine.result("ERROR", r.problem()); return; }
        list = r.rows("PROFILE_HEADER_TBL");
        for (i = 0; i < list.length; i++) { heads.push(list[i]); }
    }

    // STEP 2 - CALL PFL_READ_PROFILE_FROM_DB per profile: its newest version (PROFILE_VERSION left at its default).
    //   inputs    PROFILE_NAME
    //   reads     table DTAB: the lines of the profile; a line with PARNAME is a parameter (PVALUE as written), a line without one is a comment
    //   exceptions PFL_DOESNT_EXIST, AUTHORIZATION_MISSING
    //   The rows are read before the next call (an answer can be read only until the same function module is called again).
    for (i = 0; i < heads.length; i++) {
        h = heads[i];
        r = engine.call("profile " + h.PFNAME, "PFL_READ_PROFILE_FROM_DB", { PROFILE_NAME: h.PFNAME });
        if (!r.ok) { engine.result("ERROR", "profile " + h.PFNAME + ": " + r.problem()); return; }
        lines = r.rows("DTAB");
        returned += lines.length;
        n = 0;
        for (k = 0; k < lines.length; k++) {
            examined++;
            if (lines[k].PARNAME === "") { continue; }
            n++;
            rows.push({ PROFILE: h.PFNAME, TYPE: h.TYPE, SERVER: h.SERVERNAME, NAME: lines[k].PARNAME, VALUE: lines[k].PVALUE, STATE: lines[k].PSTATE });
        }
        profiles.push({ PROFILE: h.PFNAME, TYPE: h.TYPE, VERSION: h.VERSNR, SERVER: h.SERVERNAME, FILE: h.PFFILE, TEXT: h.TXT, CHANGED_ON: h.MDATE, CHANGED_BY: h.MUSR, PARAMETERS: n });
        if (h.SERVERNAME !== "" && !servers[h.SERVERNAME]) { servers[h.SERVERNAME] = 1; serverCount++; }
    }

    // STEP 3 - hand over the profiles and their parameters and report. Information only: the status is OK.
    engine.emit("profiles", profiles, { expected: heads.length, examined: profiles.length });
    engine.emit("parameters", rows, { expected: returned, examined: examined });
    engine.result("OK", profiles.length + " profile(s) in the database for " + serverCount + " server name(s), " + rows.length + " parameter line(s)");
}
