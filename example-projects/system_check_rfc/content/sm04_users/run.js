// content\sm04_users\run.js - SM04: user sessions and the memory they use. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found

function run(engine, params) {
    var srv, servers, s, inst, r, rows, i, m, row, out = [], total = 0, over = 0, notes = [], mb, biggest = null;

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
