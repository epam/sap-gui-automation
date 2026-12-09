// content\scenario.js - OPTIONAL: the tasks of this working folder in the order they run (one scenario per folder; more work = more tasks, or another folder).
// No logic and no data passing between tasks; each task also runs alone (runner.js <task>). One logon, shared parameters, one report.
// CONTENT file: identical on every system, no system-specific values (those go to system_parameters\<SID>\).
// File defines exactly: var SCENARIO = {...};
var SCENARIO = {
    NAME: "{{scenario_name}}",
    DESCRIPTION: "{{one sentence}}",

    // Run in this order. Each name is a folder next to this file (task.js + run.js).
    TASKS: ["{{task_id_1}}", "{{task_id_2}}"],

    // The report (content\report.js) is built after the run when that file exists. Uncomment to switch it off.
    // REPORT: false,

    // Overrides for this scenario: NAME (every task that has it) or task.NAME (one task). Same on every system.
    PARAMS: {
        // "{{task_id_1}}.{{NAME}}": 12
    }

    // Tool mode (reference\tool-mode.md): only when the project is published as a tool for an AI caller. Normally written by the tool builder, not by hand.
    // ,
    // TOOL: {
    //     CONTRACT: 1,
    //     NAME: "{{tool_name}}",
    //     MODE: "read",
    //     SYSTEMS: ["{{SID}}"],
    //     LOGON: "per_call",
    //     PUBLISH_ID: "{{publish id}}",
    //     SELECT: ["{{task_id_1}}", "{{task_id_2}}"],   // optional: the tasks the caller may run alone (only=...)
    //     AS_TOOLS: "one",   // optional: "per_item" = one MCP tool per task of SELECT; then every EXPOSE name must be written task.NAME
    //     EXPOSE: [
    //         { NAME: "{{task_id_1}}.{{NUMBER_PARAM}}", MIN: 1, MAX: 7, MEANING: "{{what it is, unit, default}}" },
    //         { NAME: "{{task_id_1}}.{{TEXT_PARAM}}", PATTERN: "^[A-Za-z0-9 _-]{1,20}$", MEANING: "{{what it is, default}}" }
    //     ],
    //     // The next three are read by the tool builder, not by the engine: they are what the AI knows about the tool.
    //     FOR_AI: "{{what the tool answers and when to use it}}",
    //     ITEM_NOTES: { "{{task_id_1}}": "{{what it answers, roughly how long, assumption or limit}}" },
    //     EXPECTED_SECONDS: 60
    // }
};
