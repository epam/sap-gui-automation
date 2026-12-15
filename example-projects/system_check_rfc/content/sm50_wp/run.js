// content\sm50_wp\run.js - SM50: work processes that are stopped or run too long. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found

function run(engine, params) {
    var srv, servers, s, inst, r, rows, i, w, row, out = [], total = 0, stopped = 0, tooLong = 0, notes = [], sec, longest = null;

    // STEP 1 - CALL TH_SERVER_LIST: the application servers; the work process list is asked for each of them.
    //   reads     table LIST, column NAME = the instance name
    srv = engine.call("servers", "TH_SERVER_LIST", {});
    if (!srv.ok) { engine.result("ERROR", srv.problem()); return; }
    servers = srv.rows("LIST");
    if (servers.length === 0) { engine.result("ERROR", "TH_SERVER_LIST returned no application servers"); return; }

    for (s = 0; s < servers.length; s++) {
        inst = servers[s].NAME;

        // STEP 2 - CALL TH_WPINFO once per server (SRVNAME = the server of this round).
        //   reads     table WPLIST: WP_INDEX, WP_TYP, WP_PID, WP_STATUS, WP_ELTIME, WP_BNAME, WP_MANDT, WP_REPORT, WP_ACTION, WP_TABLE, WP_WAITING
        r = engine.call("work processes " + inst, "TH_WPINFO", { SRVNAME: inst });
        if (!r.ok) { notes.push(inst + ": " + r.problem()); continue; }
        rows = r.rows("WPLIST");
        total += rows.length;

        // STEP 3 - judge every work process: stopped, or running longer than the limit.
        for (i = 0; i < rows.length; i++) {
            w = rows[i];
            sec = /^\s*\d+$/.test(w.WP_ELTIME) ? parseInt(w.WP_ELTIME, 10) : -1;
            row = { SERVER: inst, NO: w.WP_INDEX, TYPE: w.WP_TYP, PID: w.WP_PID, STATUS: w.WP_STATUS, ELAPSED_SEC: sec < 0 ? "" : String(sec), USER: w.WP_BNAME, CLIENT: w.WP_MANDT, PROGRAM: w.WP_REPORT, ACTION: w.WP_ACTION, TABLE: w.WP_TABLE, WAIT_REASON: w.WP_WAITING, FINDING: "" };
            if (/^(stop|kill|end)/i.test(w.WP_STATUS)) { row.FINDING = "stopped"; stopped++; }
            else if (/^running/i.test(w.WP_STATUS) && sec > params.MAX_RUN_SEC) {
                row.FINDING = "long running";
                tooLong++;
                if (longest === null || sec > longest.sec) { longest = { sec: sec, row: row }; }
            }
            out.push(row);
        }
    }

    // STEP 4 - hand over every work process. The engine checks that the rows handed over equal the rows the system returned.
    engine.emit("work_processes", out, { expected: total, examined: out.length });

    // STEP 5 - the verdict. A server that could not be read makes the task ERROR; otherwise a stopped or long running work process is a finding.
    if (notes.length > 0) { engine.result("ERROR", notes.join("; ")); return; }
    if (stopped + tooLong === 0) { engine.result("OK", total + " work process(es) on " + servers.length + " server(s), none stopped or running longer than " + params.MAX_RUN_SEC + " s"); return; }
    engine.result("FINDINGS", stopped + " stopped, " + tooLong + " running longer than " + params.MAX_RUN_SEC + " s" + (longest !== null ? "; longest: " + longest.row.TYPE + " " + longest.row.NO + " of " + longest.row.USER + ", " + longest.sec + " s" : ""));
}
