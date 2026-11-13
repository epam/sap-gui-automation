// content\scenario.js - EXAMPLE scenario: read-only checks after a system copy, built with the example steps next to this file.
// The one scenario of a project. Steps run in the order of this list. Each step is a folder next to this file (run.js, config.js, optional check.js).
// A step has a pre-check / post-check only if it says so here; what is asserted is in <step>\check.js:
//   pre:  "skip"     the step is skipped when its pre-check passes ("already done"); judges the screen the PREVIOUS step left
//         "stop"     the scenario stops when the pre-check fails
//         "continue" only logged
//   post: "continue" a failed post-check is a finding: logged, the run goes on (the run result is FAILED at the end)
//         "stop"     a failed post-check stops the scenario
//   A post-check judges the screen the step itself ended on. Steps without pre/post are evidence only: the final screenshot and screen dump
//   are judged by a person.
// Number the steps in tens (// 10, // 20 ...) so a step can be inserted later (// 25).
// CONTENT file: identical on every system, NO system-specific values. A value in a {PLACEHOLDER} comes from the step's config.js (same on every
// system, or a language default such as EMPTY_LIST_TEXT in smq1\config.js), is built in from the live session ({SYSTEM_ID} {CLIENT} {USER}
// {LANGUAGE} {SERVER}), or - only if it is system-specific - from the system parameters. Run (double-click engine\runner.js, or):
//   cscript //nologo <engine>\runner.js /content:<content> /out:<out> [/system:<system_parameters>\DEV]
//
// Values the system parameters must supply (ONLY kind "system-specific: no default, set in system_parameters\<SID>\global.js"; this example needs
// them because its systems differ in these respects; a project where nothing differs has no system_parameters folder and lists "none" here):
//   DATE_FORMAT      date format of the SAP users of the system, for example dd.mm.yyyy (dates @today-7 ...)
//   UTC_OFFSET       hours between UTC and the SAP system time, for example +1 (dates @today-7 ...)
// rz12 needs nothing typed: it compares with {SERVER} and {SYSTEM_ID} (built in from the live session) and with the instance list that sm51 reads
// from the system and exports (INSTANCES), see the first and the fifth step.
var SCENARIO = {
    NAME: "checks_example",
    REPORT: true,
    DESCRIPTION: "Example: no locks (sm12), no qRFC queue entries (smq1), no high severity log messages (sm21), only instances of this system in the RFC server groups (rz12, with the instance list of sm51), servers listed (sm51 and sm50, evidence only)",
    PARAMS: {
        // Look-back window of the date-range step: the last 7 days up to today. Format and time zone come from DATE_FORMAT and UTC_OFFSET (system parameters here, because this example's systems differ; otherwise the defaults).
        DATE_FROM: "@today-7",
        DATE_TO: "@today"
    },
    STEPS: [
        // 10 - producer: evidence for a person (no check) and it exports the instance names of this system (INSTANCES), read from the grid; the rz12 step below takes them
        { step: "sm51" },
        // 20 - count pattern: filter in SAP with the step's parameters, then expect 0 rows (sm12\check.js)
        { step: "sm12", post: "continue" },
        // 30 - empty classic list: the text is English (the skill assumes an English logon); its recorded default is in smq1\config.js (smq1\check.js)
        { step: "smq1", post: "continue" },
        // 40 - date range from the scenario PARAMS above; a finding must not stop the other checks (sm21\check.js)
        { step: "sm21", post: "continue" },
        // 50 - knowledge the check lacks, read from the system instead of typed: only instances that sm51 listed may appear (rz12\check.js, ASSUMES / LIMIT in its header)
        { step: "rz12", post: "continue", input: { INSTANCES: "sm51.INSTANCES" } },
        // 60 - evidence only: no check.js, a person reads the final screenshot and dump
        { step: "sm50" }
    ]
};
