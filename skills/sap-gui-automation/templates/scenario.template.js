// content\scenario.js - {{DESCRIPTION}}
// The ONE scenario of this project (one working folder = one scenario). Steps run in the order of this list, top to bottom.
// Each step is a folder next to this file (run.js, config.js, optional check.js). A step has a pre-check / post-check only if it says so here;
// what is asserted is in <step>\check.js (template: check.template.js). pre / post set what happens when the check passes or fails:
//   pre:  "skip"     the step is skipped when its pre-check passes ("already done"); judges the screen the PREVIOUS step left
//         "stop"     the scenario stops when the pre-check fails
//         "continue" only logged
//   post: "continue" a failed post-check is a finding: logged, the run goes on (the run result is FAILED at the end)
//         "stop"     a failed post-check stops the scenario
//   A post-check judges the screen the step itself ended on. Steps without pre/post are evidence only: the final screenshot and screen dump
//   are judged by a person. To judge another screen, put a read-only open step before the step; a check needed in the middle of a script
//   means: split the script into two steps.
// Number the steps in tens with a comment (// 10, // 20 ...) so a step can be inserted later (// 25); the position in the list is what runs.
// CONTENT file: identical on every system. It contains NO system-specific values (users, clients, systems, object names,
// absolute dates, expected values that differ per system). Use {PLACEHOLDERS}; a value comes from the step's config.js (same on every system,
// or a language default), is built in from the live session, or - only if it is system-specific - from the system parameters (optional):
//   system_parameters\<SID>\global.js, system_parameters\<SID>\scenario.js, system_parameters\<SID>\<step>\config.js
// Run: double-click engine\runner.js, or cscript //nologo <engine>\runner.js [/system:<dir>] [KEY=VALUE ...]
//
// Values the system parameters must supply (ONLY the ones of kind "system-specific: no default, set in system_parameters\<SID>\global.js",
// one line each, or "none"; a person preparing another system works from this list). Everything else has its default in the steps' config.js,
// and built-in placeholders ({SYSTEM_ID} {CLIENT} {USER} {LANGUAGE} {SERVER}) need nothing:
//   {{PLACEHOLDER}}   what it is, for example "host name of the source system of the copy"
//   DATE_FORMAT, UTC_OFFSET   only when a dynamic date (@today ...) is used and these differ between the systems the project runs on
var SCENARIO = {
    // Optional: name used in the log and in the output folders (default "scenario").
    // NAME: "{{NAME}}",
    // Optional: true = the runner starts content\report.js after the run; it writes a report from the log and the evidence.
    // REPORT: true,
    DESCRIPTION: "{{DESCRIPTION}}",
    // Scenario LOGIC only, for example relative dates (format and time zone default to dd.mm.yyyy and the PC clock, or come from the system parameters:
    // DATE_FORMAT, UTC_OFFSET) or constants of the procedure. Never a value that differs between systems.
    PARAMS: {
        // DATE_FROM: "@today-7",   // look-back window: the last 7 days up to today (ask the user for N)
        // DATE_TO: "@today"
    },
    STEPS: [
        // 10 - {{what this step does}}
        { step: "{{STEP}}" },
        // 20 - a step with a check: the step folder must contain check.js with the matching part (PRE for pre:, POST for post:)
        { step: "{{STEP}}", pre: "skip", post: "stop" }
        // Optional per step: params: { NAME: "value" } (logic-level parameters for this step only),
        //                    onError: "continue" (go on with the next step when the script itself fails; default: the scenario stops).
        //                      Put it on every step of a checklist of independent read-only steps, so one screen that behaves differently on another system does not hide the rest.
        //                    input: { KEY: "<earlier step>.<NAME>" } (a list the earlier step exported with exportValues("<NAME>", [..]); the step's
        //                      config.js declares KEY: [] and its run.js loops over CONFIG.KEY and/or its check.js uses {KEY}; see reference\scenarios-and-checks.md, "Values between steps").
    ]

    // Tool mode (reference\tool-mode.md): only when the project is published as a tool for an AI caller. Normally written by the tool builder, not by hand.
    // ,
    // TOOL: {
    //     CONTRACT: 1,
    //     NAME: "{{tool_name}}",
    //     MODE: "read",
    //     SYSTEMS: ["{{SID}}"],
    //     LOGON: "open_session",
    //     PUBLISH_ID: "{{publish id}}",
    //     SELECT: ["{{STEP}}"],   // optional: the steps the caller may run alone (only=...); only independent steps
    //     AS_TOOLS: "one",   // optional: "per_item" = one MCP tool per step of SELECT; then every EXPOSE name must be written step.NAME
    //     SCREENSHOTS: "on_request",   // false = never (default), "on_request" = only when the person asks at confirmation, true = always
    //     EXPOSE: [
    //         { NAME: "{{DATE_FROM}}", PATTERN: "^@today(-[0-9]{1,2})?$", MEANING: "{{what it is, format, default}}" }
    //     ],
    //     // The next three are read by the tool builder, not by the engine: they are what the AI knows about the tool.
    //     FOR_AI: "{{what the tool answers and when to use it}}",
    //     ITEM_NOTES: { "{{STEP}}": "{{what it answers, roughly how long, assumption or limit}}" },
    //     EXPECTED_SECONDS: 300
    // }
};
