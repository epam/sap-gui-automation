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
    },

    // Tool mode (contract 1, reference\tool-mode.md of the skill): what an AI client may do with this scenario once it is published as a tool.
    // The engine reads CONTRACT .. PUBLISH_ID and SELECT / AS_TOOLS / EXPOSE; FOR_AI, ITEM_NOTES, MEANING and EXPECTED_SECONDS are texts for the AI that reads the tool.
    TOOL: {
        CONTRACT: 1,
        NAME: "basis_checks",
        MODE: "read",
        SYSTEMS: ["DEV"],
        LOGON: "per_call",
        PUBLISH_ID: "20261209-163039",
        SELECT: ["st22_dumps", "sm21_syslog", "smq1_outbound", "smq2_inbound"],
        AS_TOOLS: "per_item",
        EXPOSE: [
            { NAME: "st22_dumps.DAYS", MIN: 1, MAX: 7, MEANING: "Short dumps: how many days to look at, today included (1 = today only). Default 1." },
            { NAME: "sm21_syslog.HOURS", MIN: 1, MAX: 48, MEANING: "System log: how many hours back from now. Default 24." }
        ],
        FOR_AI: "Looks at ABAP short dumps, the system log and qRFC queues in error of one SAP system: use it to see whether the system has current problems and what they are.",
        ITEM_NOTES: {
            "st22_dumps": "Short dumps (ST22) of the window; about 5 seconds. Any dump is a finding, however harmless.",
            "sm21_syslog": "System log (SM21) of the window, errors and warnings; about 20 seconds, grows with the window.",
            "smq1_outbound": "Outbound qRFC queues (SMQ1) with errors or stopped; a snapshot of now.",
            "smq2_inbound": "Inbound qRFC queues (SMQ2) with errors or stopped; a snapshot of now."
        },
        EXPECTED_SECONDS: 60
    }
};
