// content\{{TASK_ID}}\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
// File defines exactly: var TASK = {...};   The folder name must equal ID.
var TASK = {
    ID: "{{TASK_ID}}",
    TITLE: "{{short title, for example ST22 - ABAP short dumps}}",
    DESCRIPTION: "{{one sentence: what is checked or extracted}}",

    // Parameters of the task. TYPE: number | text. KIND: "tunable default" (same default everywhere, may be overridden per system or per run)
    // or "system-specific" (differs per system; the value goes to system_parameters\<SID>\<task>\config.js, DEFAULT may be "CHANGE_ME").
    PARAMS: [
        { NAME: "{{NAME}}", TYPE: "number", DEFAULT: 1, KIND: "tunable default", MEANING: "{{what it means, unit, format}}" }
    ],

    // Function modules the code may call. ACCESS: read or write (SAP has no such attribute; this is our own safety marking, not security).
    // A function module that is not known to be read-only is "write". Tasks that change data are not supported yet.
    FUNCTION_MODULES: [
        { NAME: "{{FUNCTION_MODULE}}", ACCESS: "read", PURPOSE: "{{what it returns}}" }
    ],

    // Datasets the code hands to the engine with engine.emit. PRIMARY datasets are listed in the report, the others only written to a file.
    // Column TYPE: text | number | date (YYYY-MM-DD) | time (HH:MM:SS) | timestamp (YYYY-MM-DD HH:MM:SS).
    DATASETS: [
        { ID: "{{dataset}}", TITLE: "{{title}}", PRIMARY: true, COLUMNS: [
            { NAME: "{{FIELD}}", TITLE: "{{column title}}", TYPE: "text", MEANING: "{{what the column holds}}" }
        ] }
    ],

    // Shown in every report: what the task takes for granted and where that stops being true. Say "inferred from a sample, not verified" when it is.
    ASSUMPTIONS: [
        "{{assumption 1}}"
    ],

    // The rule that turns the data into a status, in words (the code implements exactly this).
    VERDICT: "{{FINDINGS when ...; OK when ...; ERROR when ...}}"
};
