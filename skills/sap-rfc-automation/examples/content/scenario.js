// content\scenario.js - OPTIONAL: the tasks of this working folder in the order they run (one scenario per folder; more work = more tasks, or another folder).
// No logic and no data passing between tasks; each task also runs alone (runner.js <task>). One logon, shared parameters, one report.
// CONTENT file: identical on every system, no system-specific values (those go to system_parameters\<SID>\).
var SCENARIO = {
    NAME: "basis_checks",
    DESCRIPTION: "Daily look at short dumps, the system log and the qRFC queues (read-only).",

    // Run in this order. Each name is a folder next to this file (task.js + run.js).
    TASKS: ["st22_dumps", "sm21_syslog", "smq1_outbound", "smq2_inbound"],

    // The report (content\report.js) is built after the run when that file exists. Uncomment to switch it off.
    // REPORT: false,

    // Overrides for this scenario: NAME (every task that has it) or task.NAME (one task). Same on every system.
    PARAMS: {
        // "sm21_syslog.HOURS": 12
    }
};
