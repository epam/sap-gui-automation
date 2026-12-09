// content\st22_dumps\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "st22_dumps",
    TITLE: "ST22 - ABAP short dumps",
    DESCRIPTION: "Lists the ABAP short dumps of the last DAYS days (today and the days before) with runtime error, exception, program and message text.",

    // Kinds: "tunable default" (same default everywhere, may be overridden per system or per run), "system-specific" (differs per system).
    PARAMS: [
        { NAME: "DAYS", TYPE: "number", DEFAULT: 1, KIND: "tunable default", MEANING: "Window in days: today and the (DAYS - 1) days before it, 00:00:00 to 23:59:59." }
    ],

    // Function modules the code may call. ACCESS: read or write (SAP has no such attribute; this is our own safety marking).
    FUNCTION_MODULES: [
        { NAME: "/SDF/GET_DUMP_LOG", ACCESS: "read", PURPOSE: "short dumps of a date range, one row per dump" }
    ],

    // Datasets the code hands to the engine. PRIMARY datasets are listed in the report, the others only written to a file.
    // Column TYPE: text | number | date (YYYY-MM-DD) | time (HH:MM:SS) | timestamp (YYYY-MM-DD HH:MM:SS). The code may override a title (here the system supplies the titles of FIELD1..FIELD12).
    DATASETS: [
        { ID: "dumps", TITLE: "Short dumps", PRIMARY: true, COLUMNS: [
            { NAME: "E2E_DATE", TITLE: "Date", TYPE: "date", MEANING: "Date of the dump (system date)." },
            { NAME: "E2E_TIME", TITLE: "Time", TYPE: "time", MEANING: "Time of the dump (system time)." },
            { NAME: "E2E_USER", TITLE: "User", TYPE: "text", MEANING: "User that caused the dump, with the client appended." },
            { NAME: "E2E_HOST", TITLE: "Host", TYPE: "text", MEANING: "Application server (instance) where the dump occurred." },
            { NAME: "FIELD1", TITLE: "FIELD1", TYPE: "text", MEANING: "Runtime error name (inferred from a sample; the system also returns its own title)." },
            { NAME: "FIELD2", TITLE: "FIELD2", TYPE: "text", MEANING: "Exception class (inferred from a sample; the system also returns its own title)." },
            { NAME: "FIELD4", TITLE: "FIELD4", TYPE: "text", MEANING: "Program or class in which the dump occurred (inferred from a sample)." },
            { NAME: "FIELD9", TITLE: "FIELD9", TYPE: "text", MEANING: "Error message text (inferred from a sample)." }
        ] }
    ],

    // Shown in every report. What this task takes for granted and where it stops being true.
    ASSUMPTIONS: [
        "Whether the function reads the dumps of all application servers or only of the one connected to is not verified.",
        "The window is computed from the clock of this PC, in days; a difference of hours to the system clock matters only at the day boundaries."
    ],

    // The rule that turns the data into a status, in words.
    VERDICT: "FINDINGS when at least one short dump is in the window; OK when there is none (exception NO_DATA_FOUND counts as none); ERROR when the call fails."
};
