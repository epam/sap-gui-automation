// content\sp01_spool\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sp01_spool",
    TITLE: "SP01 - spool requests in error",
    DESCRIPTION: "Lists the spool requests of the last DAYS days (today and the days before) that have output requests with problems or errors.",

    PARAMS: [
        { NAME: "DAYS", TYPE: "number", DEFAULT: 1, KIND: "tunable default", MEANING: "Window in days: today and the (DAYS - 1) days before it, in system time." }
    ],

    FUNCTION_MODULES: [
        { NAME: "RFC_READ_TABLE", ACCESS: "read", PURPOSE: "read table TSP01 (spool requests) for the error counters, with a short field list" },
        { NAME: "SUPA_GET_SYSTEM_DATE_TIME", ACCESS: "read", PURPOSE: "the current date and time of the system, to compute the window" },
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "the time zone of the system, to label its times" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "requests", TITLE: "Spool requests in error", PRIMARY: true, COLUMNS: [
            { NAME: "NUMBER", TITLE: "Spool no.", TYPE: "text", MEANING: "Spool request number." },
            { NAME: "CREATED", TITLE: "Created", TYPE: "timestamp", MEANING: "Time the request was created (system time)." },
            { NAME: "OWNER", TITLE: "Owner", TYPE: "text", MEANING: "User that owns the request." },
            { NAME: "DEVICE", TITLE: "Output device", TYPE: "text", MEANING: "Output device of the request." },
            { NAME: "TITLE", TITLE: "Title", TYPE: "text", MEANING: "Title of the request." },
            { NAME: "PROBLEMS", TITLE: "With problems", TYPE: "number", MEANING: "Number of output requests with problems (RQPJSERR)." },
            { NAME: "ERRORS", TITLE: "With errors", TYPE: "number", MEANING: "Number of output requests with errors, nothing printed (RQPJHERR)." },
            { NAME: "ERROR_FLAG", TITLE: "Error status", TYPE: "text", MEANING: "Error status of the request itself (RQERROR); 0 or empty is no error." }
        ] }
    ],

    ASSUMPTIONS: [
        "A request is in error when it has output requests with problems or errors, or when its own error status is neither 0 nor empty. The meaning of the error status values is not verified on a request that has one.",
        "The list is limited to 5000 rows; a result of that size is reported as incomplete."
    ],

    VERDICT: "FINDINGS when at least one spool request created in the window is in error; OK when there is none; ERROR when a call fails."
};
