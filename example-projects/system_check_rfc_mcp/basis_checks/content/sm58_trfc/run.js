// content\sm58_trfc\run.js - SM58: tRFC calls in error in the last DAYS days. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), value(name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text)                 a note for the report

var RULE = "FINDINGS when at least one tRFC call in state SYSFAIL or CPICERR is in the window; OK when there is none; ERROR when a call fails or the function module reports an error.";
var ASSUMPTIONS_TEXT = "The function module filters by a UTC time stamp; its time zone handling is not verified, so the request starts one day earlier and the window is applied again here on the date and time of each call (system time). | Only the states SYSFAIL and CPICERR are read, one call each; other states of a tRFC call (for example waiting to be sent) are not judged.";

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
    var clock, from, early, states = ["SYSFAIL", "CPICERR"], s, r, rows, i, when, row, out = [], returned = 0, counts = {}, parts = [];

    // STEP 1 - the window in system time; the request starts one day earlier because the time zone of the filter is not verified.
    clock = systemNow(engine, ctx);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }
    from = windowStart(clock.now, params.DAYS);
    early = new Date(from.getTime() - 24 * 3600 * 1000);
    engine.note("Window: from " + ymd(from) + " 00:00:00 system time (the request starts at " + ymd(early) + ").");

    for (s = 0; s < states.length; s++) {
        // STEP 2 - CALL /SDF/GPC_GET_TRFC_ERRORS once per state.
        //   inputs    IV_ARFCSTATE = the state of this round, IV_TIMESTAMP_FROM = the start of the request (YYYYMMDDHHMMSS)
        //   reads     table ET_ARFCSSTATE, one row per call in that state; EV_ERROR_MESSAGE is filled when the function module failed
        r = engine.call("tRFC " + states[s], "/SDF/GPC_GET_TRFC_ERRORS", { IV_ARFCSTATE: states[s], IV_TIMESTAMP_FROM: ymd(early) + "000000" });
        if (!r.ok) { engine.result("ERROR", r.problem()); return; }
        if (r.value("EV_ERROR_MESSAGE") !== "") { engine.result("ERROR", "the function module reported: " + r.value("EV_ERROR_MESSAGE")); return; }
        rows = r.rows("ET_ARFCSSTATE");
        returned += rows.length;

        // STEP 3 - apply the window to the date and time of each call (the rows are read now: the next round replaces this answer).
        for (i = 0; i < rows.length; i++) {
            when = fromText(rows[i].ARFCDATUM, rows[i].ARFCUZEIT);
            if (when !== null && when.getTime() < from.getTime()) { continue; }
            row = { STATE: rows[i].ARFCSTATE, DATE: rows[i].ARFCDATUM, TIME: rows[i].ARFCUZEIT, FUNCTION: rows[i].ARFCFNAM, DESTINATION: rows[i].ARFCDEST, USER: rows[i].ARFCUSER, TCODE: rows[i].ARFCTCODE, RETRIES: rows[i].ARFCRETRYS, HOST: rows[i].ARFCRHOST, MESSAGE: rows[i].ARFCMSG };
            out.push(row);
            counts[row.STATE] = (counts[row.STATE] || 0) + 1;
        }
    }

    // STEP 4 - hand over the calls in the window; the engine is told how many rows the system returned (some were outside the window).
    engine.emit("calls", out, { expected: returned, examined: returned });

    // STEP 5 - the verdict. Rule: any call in error in the window is a finding.
    if (out.length === 0) { engine.result("OK", "no tRFC calls in error in the window"); return; }
    for (s = 0; s < states.length; s++) { if (counts[states[s]]) { parts.push(states[s] + " x" + counts[states[s]]); } }
    engine.result("FINDINGS", out.length + " tRFC call(s) in error: " + parts.join(", "));
}
