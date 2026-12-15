// content\sysinfo\run.js - system information and software components. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), value(name), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found

var RULE = "OK when both calls answer; never FINDINGS (information only); ERROR when a call fails.";
var ASSUMPTIONS_TEXT = "The fields of the system structure other than system id, host, release, database and operating system are read by name and not verified on every release; a value that is empty was not returned. | The component list is the content of table CVERS as /SDF/SWCM_GET_SYSTEM_INFO returns it (a function of the ST-PI add-on).";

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
    var info, comp, i, items = [], rows = [], texts = {}, refs, parts, name, version, clock;

    // STEP 1 - CALL RFC_SYSTEM_INFO: the system data. Structure RFCSI_EXPORT (field names are known from the function's documentation, they cannot be listed through COM)
    //   and two scalars. A field the system does not return reads as empty.
    info = engine.call("system info", "RFC_SYSTEM_INFO", {});
    if (!info.ok) { engine.result("ERROR", info.problem()); return; }
    parts = [
        ["System id", info.field("RFCSI_EXPORT", "RFCSYSID")],
        ["Instance number", info.value("INSTANCE_NUMBER")],
        ["Host", info.field("RFCSI_EXPORT", "RFCHOST2") || info.field("RFCSI_EXPORT", "RFCHOST")],   // RFCHOST is cut at 8 characters
        ["SAP release", info.field("RFCSI_EXPORT", "RFCSAPRL")],
        ["Kernel release", info.field("RFCSI_EXPORT", "RFCKERNRL")],
        ["Database system", info.field("RFCSI_EXPORT", "RFCDBSYS")],
        ["Database host", info.field("RFCSI_EXPORT", "RFCDBHOST")],
        ["Operating system", info.field("RFCSI_EXPORT", "RFCOPSYS")],
        ["Character code page", info.field("RFCSI_EXPORT", "RFCCHARTYP")],
        ["S/4HANA", info.value("S4_HANA") === "X" ? "yes" : "no"],
        ["Time zone, RFCTZONE (seconds, as SAP returns it)", info.field("RFCSI_EXPORT", "RFCTZONE")],
        ["Daylight saving, RFCDAYST", info.field("RFCSI_EXPORT", "RFCDAYST")]
    ];
    for (i = 0; i < parts.length; i++) { items.push({ ITEM: parts[i][0], VALUE: parts[i][1] }); }
    version = info.field("RFCSI_EXPORT", "RFCSYSID") + " " + info.field("RFCSI_EXPORT", "RFCSAPRL") + " on " + info.field("RFCSI_EXPORT", "RFCDBSYS");

    // STEP 1b - the clock of the system and its zone (the answer of RFC_SYSTEM_INFO above is read by now: the same function module is called again here).
    clock = systemNow(engine, ctx);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }
    items.push({ ITEM: "System time at the run", VALUE: ctx.clock.stamp });
    items.push({ ITEM: "Zone of the system time (label, not converted)", VALUE: clock.zone });

    // STEP 2 - CALL /SDF/SWCM_GET_SYSTEM_INFO: the software components (table CVERS) and their texts.
    //   inputs    none
    //   reads     tables TT_CVERS (component, release, support package level, type) and TT_CVERS_REF (component, language, text)
    comp = engine.call("components", "/SDF/SWCM_GET_SYSTEM_INFO", {});
    if (!comp.ok) { engine.result("ERROR", comp.problem()); return; }
    refs = comp.rows("TT_CVERS_REF");
    for (i = 0; i < refs.length; i++) { if (refs[i].LANGU === "E") { texts[refs[i].COMPONENT] = refs[i].DESC_TEXT; } }
    name = comp.rows("TT_CVERS");
    for (i = 0; i < name.length; i++) {
        rows.push({ COMPONENT: name[i].COMPONENT, RELEASE: name[i].SAPRELEASE, SP_LEVEL: name[i].EXTRELEASE, TYPE: name[i].COMP_TYPE, DESCRIPTION: texts[name[i].COMPONENT] || "" });
    }

    // STEP 3 - hand over the datasets and report. Information only: the status is OK.
    engine.emit("system", items, { expected: items.length, examined: items.length });
    engine.emit("components", rows, { source: comp, table: "TT_CVERS" });
    engine.result("OK", version + ", " + rows.length + " software component(s)");
}
