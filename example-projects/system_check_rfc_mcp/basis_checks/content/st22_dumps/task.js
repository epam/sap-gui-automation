// content\st22_dumps\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "st22_dumps",
    TITLE: "ST22 - ABAP short dumps",
    DESCRIPTION: "Lists the ABAP short dumps of the last DAYS days (today and the days before) with runtime error, exception, program, transaction and termination point.",

    // Kinds: "tunable default" (same default everywhere, may be overridden per system or per run), "system-specific" (differs per system).
    PARAMS: [
        { NAME: "DAYS", TYPE: "number", DEFAULT: 1, KIND: "tunable default", MEANING: "Window in days: today and the (DAYS - 1) days before it, 00:00:00 to 23:59:59, in system time." }
    ],

    // Function modules the code may call. ACCESS: read or write (SAP has no such attribute; this is our own safety marking).
    FUNCTION_MODULES: [
        { NAME: "/SDF/GET_DUMP_LOG", ACCESS: "read", PURPOSE: "short dumps of a date range, one row per dump" },
        { NAME: "RFC_READ_TABLE", ACCESS: "read", PURPOSE: "read table SNAP_BEG (the header of each dump) for the program, include and line where the dump happened" },
        { NAME: "SUPA_GET_SYSTEM_DATE_TIME", ACCESS: "read", PURPOSE: "the current date and time of the system, to compute the window" },
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "the time zone of the system, to label its times" }
    ],

    // Datasets the code hands to the engine. PRIMARY datasets are listed in the report, the others only written to a file.
    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "dumps", TITLE: "Short dumps", PRIMARY: true, COLUMNS: [
            { NAME: "DATE", TITLE: "Date", TYPE: "date", MEANING: "Date of the dump (system date)." },
            { NAME: "TIME", TITLE: "Time", TYPE: "time", MEANING: "Time of the dump (system time)." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User that caused the dump, with the client appended." },
            { NAME: "HOST", TITLE: "Host", TYPE: "text", MEANING: "Application server (instance) where the dump occurred." },
            { NAME: "RUNTIME_ERROR", TITLE: "Runtime error", TYPE: "text", MEANING: "Name of the runtime error (FIELD1 of the dump log)." },
            { NAME: "EXCEPTION", TITLE: "Exception", TYPE: "text", MEANING: "Exception class (FIELD2)." },
            { NAME: "COMPONENT", TITLE: "Component", TYPE: "text", MEANING: "Application component of the program (FIELD3)." },
            { NAME: "PROGRAM", TITLE: "Program", TYPE: "text", MEANING: "Program or class in which the dump occurred (FIELD4)." },
            { NAME: "PACKAGE", TITLE: "Package", TYPE: "text", MEANING: "Development package of the program (FIELD5)." },
            { NAME: "TCODE", TITLE: "Transaction", TYPE: "text", MEANING: "Transaction in which the dump occurred (FIELD8); the system fills it for only some dumps." },
            { NAME: "TERMINATION_POINT", TITLE: "Termination point", TYPE: "text", MEANING: "Include (or program) and line where the dump occurred, from the dump header; empty when no header was found." },
            { NAME: "MESSAGE", TITLE: "Error short text", TYPE: "text", MEANING: "Short text of the error (FIELD9)." }
        ] }
    ],

    // Shown in every report. What this task takes for granted and where it stops being true.
    ASSUMPTIONS: [
        "The meaning of FIELD1..FIELD9 of the dump log is inferred from samples; the report notes the titles the system gives to the fields used here, so a mismatch shows.",
        "Not available: the job name. The columns of the dump log that could hold it (FIELD6, FIELD10..FIELD12) and its ID columns (TRANS_ID, ROOT_CTX_ID, CONN_ID, CONN_COUNTER) were empty in every dump of a sample of 355 dumps, and the dump header gives no job name in its first 200 characters. They are left out of the result.",
        "The termination point comes from table SNAP_BEG (first 200 characters of the header, as the table gives them) and is matched to a dump by date, time and user: two dumps of one user in the same second get the same point.",
        "Whether the function reads the dumps of all application servers or only of the one connected to is not verified."
    ],

    // The rule that turns the data into a status, in words.
    VERDICT: "FINDINGS when at least one short dump is in the window; OK when there is none (exception NO_DATA_FOUND counts as none); ERROR when a call fails."
};
