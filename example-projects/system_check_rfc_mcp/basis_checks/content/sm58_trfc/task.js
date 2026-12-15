// content\sm58_trfc\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sm58_trfc",
    TITLE: "SM58 - transactional RFC in error",
    DESCRIPTION: "Lists the tRFC calls in status SYSFAIL or CPICERR of the last DAYS days (today and the days before).",

    PARAMS: [
        { NAME: "DAYS", TYPE: "number", DEFAULT: 1, KIND: "tunable default", MEANING: "Window in days: today and the (DAYS - 1) days before it, in system time." }
    ],

    FUNCTION_MODULES: [
        { NAME: "/SDF/GPC_GET_TRFC_ERRORS", ACCESS: "read", PURPOSE: "tRFC calls (table ARFCSSTATE) in a given state" },
        { NAME: "SUPA_GET_SYSTEM_DATE_TIME", ACCESS: "read", PURPOSE: "the current date and time of the system, to compute the window" },
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "the time zone of the system, to label its times" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "calls", TITLE: "tRFC calls in error", PRIMARY: true, COLUMNS: [
            { NAME: "STATE", TITLE: "Status", TYPE: "text", MEANING: "SYSFAIL (system error) or CPICERR (communication error)." },
            { NAME: "DATE", TITLE: "Date", TYPE: "date", MEANING: "Date of the call (system time)." },
            { NAME: "TIME", TITLE: "Time", TYPE: "time", MEANING: "Time of the call (system time)." },
            { NAME: "FUNCTION", TITLE: "Function module", TYPE: "text", MEANING: "Function module of the call." },
            { NAME: "DESTINATION", TITLE: "Destination", TYPE: "text", MEANING: "RFC destination." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User that made the call." },
            { NAME: "TCODE", TITLE: "Transaction", TYPE: "text", MEANING: "Transaction of the call." },
            { NAME: "RETRIES", TITLE: "Retries", TYPE: "number", MEANING: "How often the system has tried again." },
            { NAME: "HOST", TITLE: "Host", TYPE: "text", MEANING: "Host the call came from." },
            { NAME: "MESSAGE", TITLE: "Message", TYPE: "text", MEANING: "Error text (the start of it; the system cuts it)." }
        ] }
    ],

    ASSUMPTIONS: [
        "The function module filters by a UTC time stamp; its time zone handling is not verified, so the request starts one day earlier and the window is applied again here on the date and time of each call (system time).",
        "Only the states SYSFAIL and CPICERR are read, one call each; other states of a tRFC call (for example waiting to be sent) are not judged."
    ],

    VERDICT: "FINDINGS when at least one tRFC call in state SYSFAIL or CPICERR is in the window; OK when there is none; ERROR when a call fails or the function module reports an error."
};
