// content\sm13_update\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sm13_update",
    TITLE: "SM13 - update records in error",
    DESCRIPTION: "Lists the update records that have an error entry (tables VBHDR and VBERROR) and says how many of them are from the last DAYS days.",

    PARAMS: [
        { NAME: "DAYS", TYPE: "number", DEFAULT: 1, KIND: "tunable default", MEANING: "Window in days (today and the days before it, system time) used to mark the update records that are recent." }
    ],

    FUNCTION_MODULES: [
        { NAME: "RFC_READ_TABLE", ACCESS: "read", PURPOSE: "read the tables VBERROR (error entries) and VBHDR (update headers) with a short field list" },
        { NAME: "SUPA_GET_SYSTEM_DATE_TIME", ACCESS: "read", PURPOSE: "the current date and time of the system, to compute the window" },
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "the time zone of the system, to label its times" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "errors", TITLE: "Update records in error", PRIMARY: true, COLUMNS: [
            { NAME: "KEY", TITLE: "Update key", TYPE: "text", MEANING: "Key of the update record (VBKEY)." },
            { NAME: "RECENT", TITLE: "In window", TYPE: "text", MEANING: "yes when the update header is from the last DAYS days." },
            { NAME: "DATE", TITLE: "Date", TYPE: "date", MEANING: "Date of the update record (system time); empty when the header is outside the window." },
            { NAME: "TIME", TITLE: "Time", TYPE: "time", MEANING: "Time of the update record (system time)." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User of the update request." },
            { NAME: "TCODE", TITLE: "Transaction", TYPE: "text", MEANING: "Transaction that created the update request." },
            { NAME: "REPORT", TITLE: "Program", TYPE: "text", MEANING: "Program that created the update request." },
            { NAME: "SERVER", TITLE: "Update server", TYPE: "text", MEANING: "Application server that runs the update." },
            { NAME: "FUNCTION", TITLE: "Update function", TYPE: "text", MEANING: "Update function module that failed (VBERROR-VBFUNC)." },
            { NAME: "MESSAGE", TITLE: "Message", TYPE: "text", MEANING: "Message class and number of the error (VBERROR-ARBGB and MSGNR)." }
        ] }
    ],

    ASSUMPTIONS: [
        "An update record is in error when table VBERROR has an entry for its key; this is how the monitor marks them. Inferred, not checked against SM13 on a system that has such records.",
        "VBERROR has no date: an error entry whose header is older than the window is still a finding, only its date and user are not shown.",
        "The window is applied to the date and time of the update header (VBDATE)."
    ],

    VERDICT: "FINDINGS when table VBERROR has at least one entry (an update record in error), recent or not; OK when it is empty; ERROR when a call fails."
};
