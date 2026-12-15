// content\sm04_users\run.js - SM04: user sessions and the memory they use. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found

var RULE = "FINDINGS when a session uses more than MAX_MEM_MB megabytes; OK otherwise; ERROR when a server's sessions cannot be read.";
var ASSUMPTIONS_TEXT = "The memory is the total (MEMSUMKB) the function module returns for the session; extended and heap memory are not told apart. | A session is one row of the function's answer; a user with several modes has several rows. | The list is a snapshot of now. | The time of a session is given in the time zone of the logon user, not in system time (seen on the sandbox: two hours behind the system clock); the zone of the logon user is not read.";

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
// ---- helpers: system time (the same block is in every task that needs it; tasks share no code) ----
function two(n) { return ("0" + n).slice(-2); }
function ymd(d) { return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()); }

// "YYYY-MM-DD" and "HH:MM:SS" (as the engine writes dates and times) to a Date; null when either is missing
function fromText(date, time) {
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = /^(\d{2}):(\d{2}):(\d{2})$/.exec(time || "00:00:00");
    if (!d || !t) { return null; }
    return new Date(parseInt(d[1], 10), parseInt(d[2], 10) - 1, parseInt(d[3], 10), parseInt(t[1], 10), parseInt(t[2], 10), parseInt(t[3], 10));
}

// The zone of the system clock as a label. RFCTZONE is the difference to UTC in seconds as SY-TZONE gives it (positive = west of UTC). The times are not converted.
function zoneLabel(tz) {
    var s = parseInt(tz, 10), a;
    if (isNaN(s)) { return "system time (its zone was not returned)"; }
    a = Math.abs(s);
    return "system time, UTC" + (s > 0 ? "-" : "+") + two(Math.floor(a / 3600)) + ":" + two(Math.floor((a % 3600) / 60));
}

// The clock of the SAP system (it is not the clock of this PC) and its zone. Returns { ok, now, zone, problem }; ctx.clock is read by the wrapper that labels the answer.
function systemNow(engine, ctx) {
    var r = engine.call("system time", "SUPA_GET_SYSTEM_DATE_TIME", {}), z, d, sd, st, tz = "";
    if (!r.ok) { return { ok: false, problem: r.problem() }; }
    sd = r.value("SAPDATE");
    st = r.value("SAPTIME");
    d = fromText(sd, st);
    if (d === null) { return { ok: false, problem: "the system time could not be read (SAPDATE [" + sd + "], SAPTIME [" + st + "])" }; }
    z = engine.call("system zone", "RFC_SYSTEM_INFO", {});
    if (z.ok) { tz = z.field("RFCSI_EXPORT", "RFCTZONE"); }
    ctx.clock = { now: d, zone: zoneLabel(tz), stamp: sd + " " + st, raw: tz };
    return { ok: true, now: d, zone: ctx.clock.zone };
}

// 00:00:00 of the day (days - 1) before the system day: "today and the days before it"
function windowStart(now, days) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1), 0, 0, 0); }
// ---- end of helpers: system time ----

function check(engine, params, ctx) {
    var srv, servers, s, inst, r, rows, i, m, row, out = [], total = 0, over = 0, notes = [], mb, biggest = null;

    // STEP 0 - the clock and zone of the system. The time of a session (LAST_ACTIVITY) is NOT in system time: the function module gives it in the time zone of the logon user
    // (seen on the sandbox: two hours behind the system clock). Nothing is converted; the answer says so and gives the system time to compare with.
    var clock = systemNow(engine, ctx);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }
    ctx.clock.zone = ctx.clock.zone + "; LAST_ACTIVITY is shown in the time zone of the logon user, not in system time";

    // STEP 1 - CALL TH_SERVER_LIST: the application servers; the sessions are asked for each of them.
    //   reads     table LIST, column NAME = the instance name
    srv = engine.call("servers", "TH_SERVER_LIST", {});
    if (!srv.ok) { engine.result("ERROR", srv.problem()); return; }
    servers = srv.rows("LIST");
    if (servers.length === 0) { engine.result("ERROR", "TH_SERVER_LIST returned no application servers"); return; }

    for (s = 0; s < servers.length; s++) {
        inst = servers[s].NAME;

        // STEP 2 - CALL /SDF/MON_USER_MEMORY once per server (INSTANCE = the server of this round).
        //   reads     table MODES: UNAME, TCODE, MEMSUMKB, SESSION_TYPE, TERMINAL, ACTUAL_PROGRAM, TIME
        r = engine.call("sessions " + inst, "/SDF/MON_USER_MEMORY", { INSTANCE: inst });
        if (!r.ok) { notes.push(inst + ": " + r.problem()); continue; }
        rows = r.rows("MODES");
        total += rows.length;

        // STEP 3 - memory in megabytes and the limit.
        for (i = 0; i < rows.length; i++) {
            m = rows[i];
            mb = Math.round(parseFloat(m.MEMSUMKB) / 1024 * 10) / 10;
            if (isNaN(mb)) { mb = 0; }
            row = { SERVER: inst, USER: m.UNAME, TCODE: m.TCODE, TYPE: m.SESSION_TYPE, MEMORY_MB: String(mb), TERMINAL: m.TERMINAL, PROGRAM: m.ACTUAL_PROGRAM, LAST_ACTIVITY: m.TIME, OVER: "" };
            if (mb > params.MAX_MEM_MB) {
                row.OVER = "yes";
                over++;
                if (biggest === null || mb > biggest.mb) { biggest = { mb: mb, row: row }; }
            }
            out.push(row);
        }
    }

    // STEP 4 - hand over every session; the engine checks that the rows handed over equal the rows the system returned.
    engine.emit("sessions", out, { expected: total, examined: out.length });

    // STEP 5 - the verdict. A server that could not be read makes the task ERROR; otherwise a session over the limit is a finding.
    if (notes.length > 0) { engine.result("ERROR", notes.join("; ")); return; }
    if (over === 0) { engine.result("OK", total + " session(s) on " + servers.length + " server(s), none above " + params.MAX_MEM_MB + " MB"); return; }
    engine.result("FINDINGS", over + " of " + total + " session(s) above " + params.MAX_MEM_MB + " MB; biggest: " + (biggest.row.USER || "(no user)") + " " + (biggest.row.TCODE || biggest.row.PROGRAM) + ", " + biggest.mb + " MB");
}
