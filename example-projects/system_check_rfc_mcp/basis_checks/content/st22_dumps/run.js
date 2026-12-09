// content\st22_dumps\run.js - ST22: are there ABAP short dumps in the last DAYS days? Called by the engine as run(engine, params).
//   params                            the task's parameters { NAME: value } (declared in task.js)
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), cell(table, i, col), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text), engine.say(text)  a note for the report, a line for the console;   engine.session  { sid, host, client, user, release }

function two(n) { return ("0" + n).slice(-2); }
function ymd(d) { return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()); }

function run(engine, params) {
    var r, rows, i, g, groups = {}, parts = [];

    // STEP 1 - the window: today and the (DAYS - 1) days before, as YYYYMMDD. The function module takes whole days (00:00:00 to 23:59:59 by default).
    var now = new Date();
    var from = new Date(now.getTime() - (params.DAYS - 1) * 24 * 3600 * 1000);
    engine.note("Window: " + ymd(from) + " to " + ymd(now) + ".");

    // STEP 2 - CALL /SDF/GET_DUMP_LOG: one row per short dump of the date range.
    //   inputs    DATE_FROM and DATE_TO from step 1
    //   reads     table ET_E2E_LOG (the dumps) and the structure ES_E2E_LOG_STRUCT_DESC (the titles of the generic columns FIELD1..FIELD12)
    //   exception NO_DATA_FOUND is the normal answer when there are no dumps, not an error
    r = engine.call("short dumps", "/SDF/GET_DUMP_LOG", { DATE_FROM: ymd(from), DATE_TO: ymd(now) });
    if (r.exception === "NO_DATA_FOUND") { engine.result("OK", "no short dumps in the window"); return; }
    if (!r.ok) { engine.result("ERROR", r.problem()); return; }
    rows = r.rows("ET_E2E_LOG");

    // STEP 3 - the titles of FIELD1..FIELD12: the system describes its own generic columns, so the report shows its words.
    var titles = {}, got = false, n, d;
    for (n = 1; n <= 12; n++) {
        d = r.field("ES_E2E_LOG_STRUCT_DESC", "FIELD" + n);
        if (d !== "") { titles["FIELD" + n] = d; got = true; }
    }
    engine.note(got ? "Titles of FIELD1.. come from the structure description returned by the system." : "The system returned no titles for FIELD1..FIELD12; their meaning is not verified.");

    // STEP 4 - hand over every row unchanged. The engine checks that the number of rows equals the number SAP returned.
    engine.emit("dumps", rows, { source: r, table: "ET_E2E_LOG", titles: titles });

    // STEP 5 - the verdict. Rule: any short dump in the window is a finding. The summary counts the dumps per runtime error (FIELD1).
    for (i = 0; i < rows.length; i++) {
        g = rows[i].FIELD1 || "(no error name)";
        groups[g] = (groups[g] || 0) + 1;
    }
    for (g in groups) { if (groups.hasOwnProperty(g)) { parts.push(g + " x" + groups[g]); } }

    if (rows.length === 0) { engine.result("OK", "no short dumps in the window"); }
    else { engine.result("FINDINGS", rows.length + " short dump(s): " + parts.join(", ")); }
}
