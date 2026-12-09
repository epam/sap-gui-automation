// content\scenario.js - SAP system check: the regular health checks of a system, read-only: nothing is changed in SAP.
// The ONE scenario of this project (one working folder = one scenario). Steps run in the order of this list, top to bottom.
// Each step is a folder next to this file (run.js, config.js, optional check.js). A step has a pre-check / post-check only if it says so here;
// what is asserted is in <step>\check.js:
//   pre:  "skip"     the step is skipped when its pre-check passes ("already done"); judges the screen the PREVIOUS step left
//         "stop"     the scenario stops when the pre-check fails
//         "continue" only logged
//   post: "continue" a failed post-check is a finding: logged, the run goes on (the run result is FAILED at the end)
//         "stop"     a failed post-check stops the scenario
//   A post-check judges the screen the step itself ended on. Steps without pre/post are evidence only: the final screenshot and screen dump
//   are judged by a person.
// Number the steps in tens (// 10, // 20 ...) so a step can be inserted later (// 25).
// CONTENT file: identical on every system, NO system-specific values. A value in a {PLACEHOLDER} comes from the step's config.js (same on every
// system, or a language default such as OK_TEXT in sm28\config.js), is built in from the live session ({SYSTEM_ID} {CLIENT} {USER} {LANGUAGE} {SERVER}),
// or - only if it is system-specific - from the system parameters. Run (double-click engine\runner.js, or):
//   cscript //nologo engine\runner.js
//
// Values the system parameters must supply: none. Nothing in this project is system-specific: the filters and the English texts are defaults in the
// steps' config.js, so the project has no system_parameters folder and nothing is adjusted per system. The look-back window of sm21 (7 days) is
// set in PARAMS below. It uses relative dates, so DATE_FORMAT (default dd.mm.yyyy) and UTC_OFFSET (default: the clock of this PC) apply: if the users or the
// time zone of a system differ, define them as system-specific values in system_parameters\<SID>\global.js.
var SCENARIO = {
    NAME: "system_check",
    REPORT: true,
    DESCRIPTION: "SAP system health check: system versions (sysinfo), initial consistency check (sm28), short dumps of today and yesterday (st22), system log errors (sm21), inactive objects (se80), missing tables and indexes (dbacockpit), profile consistency of the active server and in the operation modes (rz10, rz10_opmodes), one operation mode all day (sm63), update requests (sm13), locks (sm12, warning in the report), qRFC queues (smq1, smq2), failed tRFC entries (sm58)",
    PARAMS: {
        // Look-back window of sm21: the last 7 days up to today. 7 is a decision of the project, not a SAP value:
        // another window for one system goes into system_parameters\<SID>\scenario.js as DATE_FROM: "@today-N".
        DATE_FROM: "@today-7",
        DATE_TO: "@today"
    },
    // Tool mode (contract 1, reference\tool-mode.md of the skill): what an AI client may do with this scenario once it is published as a tool.
    // The engine reads CONTRACT .. PUBLISH_ID and SELECT / AS_TOOLS / EXPOSE; FOR_AI, ITEM_NOTES and EXPECTED_SECONDS are texts for the AI that reads the tool.
    TOOL: {
        CONTRACT: 1,
        NAME: "system_check",
        MODE: "read",
        SYSTEMS: ["DEV"],
        LOGON: "open_session",
        PUBLISH_ID: "20261209-163042",
        SCREENSHOTS: false,
        SELECT: ["sysinfo", "sm28", "st22", "sm21", "se80", "dbacockpit", "rz10", "rz10_opmodes", "sm63_modes", "sm13", "sm12", "smq1", "smq2", "sm58"],
        AS_TOOLS: "per_item",
        EXPOSE: [],
        FOR_AI: "Regular health check of one SAP system through the open SAP GUI session: versions, dumps, system log, inactive objects, profile consistency, operation modes, update requests, locks and queues. Read only. Use it to see whether the system has current problems; a part that fails is a finding for a person, not a defect of the tool.",
        ITEM_NOTES: {
            "sysinfo": "System status, product and component versions, kernel and database library; evidence only, no verdict.",
            "sm28": "Initial consistency check; fails unless it shows no errors reported.",
            "st22": "Short dumps of today and yesterday, all users and clients; any dump fails, the count is in the message.",
            "sm21": "System log, high severity messages of the last 7 days; any message fails.",
            "se80": "Inactive objects of all users; needs the SE80 browser-based input setting of the logon user, with it off the check fails and says so.",
            "dbacockpit": "DBA Cockpit, missing tables and indexes; any entry in any of the four groups fails.",
            "rz10": "Profile consistency of the active server; passes only with known log lines and No errors found.",
            "rz10_opmodes": "Profile consistency in the operation modes; passes only with known headings and No errors found.",
            "sm63_modes": "Operation mode timetable (normal operation); fails when a time slot has another mode than the first.",
            "sm13": "Update requests; any entry fails.",
            "sm12": "Lock entries of all clients and users; evidence only, a person judges whether any lock matters.",
            "smq1": "Outbound qRFC queues; any entry fails (restrictive on purpose).",
            "smq2": "Inbound qRFC queues; any entry fails (restrictive on purpose).",
            "sm58": "Failed tRFC entries; fails on any entry however old, so on a system in use it is usually a hint to clean up, not a defect."
        },
        EXPECTED_SECONDS: 180
    },
    STEPS: [
        // 10 - system status, product and component versions, kernel and database library: evidence only, shown as tables in the report (sysinfo)
        { step: "sysinfo", onError: "continue" },
        // 20 - initial consistency check: expects "no errors reported" (sm28\check.js)
        { step: "sm28", post: "continue", onError: "continue" },
        // 30 - short dumps of today and yesterday: any dump fails (st22\check.js). The dates are typed into the selection fields in the user date format (DATE_FORMAT, default dd.mm.yyyy)
        { step: "st22", post: "continue", onError: "continue", params: { DATE_FROM: "@today-1", DATE_TO: "@today" } },
        // 40 - system log, high severity messages of the last 7 days: expects 0 (sm21\check.js)
        { step: "sm21", post: "continue", onError: "continue" },
        // 50 - inactive objects of all users: read-only. Needs SE80 Utilities > Settings > "Browser-Based Input Fields" for the logon user; the step never changes it. With the setting off the check fails
        //      and says so (adjust the setting or check manually); otherwise it expects no inactive object (se80\check.js, ASSUMES / LIMIT in its header)
        { step: "se80", post: "continue", onError: "continue" },
        // 60 - DBA Cockpit > Diagnostics > Missing Tables and Indexes: expects no entry in any of the four result groups (dbacockpit\check.js)
        { step: "dbacockpit", post: "continue", onError: "continue" },
        // 70 - profile consistency, both RZ10 checks (Utilities > Check all profiles): of the active server (rz10\check.js) and in the operation modes (rz10_opmodes\check.js); every line of each log must be a known one
        { step: "rz10", post: "continue", onError: "continue" },
        { step: "rz10_opmodes", post: "continue", onError: "continue" },
        // 80 - operation mode timetable (SM63, normal operation): fails when any time slot has another operation mode than the first one (the step judges it itself, see sm63_modes\run.js)
        { step: "sm63_modes", onError: "continue" },
        // 90 - update requests: expects an empty list (sm13\check.js)
        { step: "sm13", post: "continue", onError: "continue" },
        // 100 - lock entries, all clients and users: no PASS/FAIL in the run; the report shows a Warning when any lock exists and a person judges (report.js, WARN_RULES)
        { step: "sm12", onError: "continue" },
        // 110 - qRFC queues: expects the empty-list text (smq1\check.js, smq2\check.js)
        { step: "smq1", post: "continue", onError: "continue" },
        { step: "smq2", post: "continue", onError: "continue" },
        // 120 - tRFC: expects 0 failed entries (sm58\check.js)
        { step: "sm58", post: "continue", onError: "continue" }
    ]
};
