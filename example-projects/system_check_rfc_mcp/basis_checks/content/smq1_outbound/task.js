// content\smq1_outbound\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "smq1_outbound",
    TITLE: "SMQ1 - outbound qRFC queues in error",
    DESCRIPTION: "Lists the outbound qRFC queues that the system itself reports as being in error.",

    PARAMS: [],

    FUNCTION_MODULES: [
        { NAME: "TRFC_QOUT_GET_ERROR_QUEUES", ACCESS: "read", PURPOSE: "outbound queues in error state, with the function module's own default selection" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "queues", TITLE: "Queues in error", PRIMARY: true, COLUMNS: [
            { NAME: "QNAME", TITLE: "Queue", TYPE: "text", MEANING: "Name of the queue." },
            { NAME: "DEST", TITLE: "Destination", TYPE: "text", MEANING: "RFC destination of the queue." },
            { NAME: "QSTATE", TITLE: "State", TYPE: "text", MEANING: "Queue state as returned by the system (a code)." },
            { NAME: "QCOUNT", TITLE: "Entries", TYPE: "number", MEANING: "Number of entries in the queue." },
            { NAME: "QLUWCNT", TITLE: "LUWs", TYPE: "number", MEANING: "Number of LUWs in the queue." },
            { NAME: "QRFCUSER", TITLE: "User", TYPE: "text", MEANING: "User that created the first entry." },
            { NAME: "QRFCFNAM", TITLE: "Function", TYPE: "text", MEANING: "Function module of the first entry." },
            { NAME: "QRFCDATUM", TITLE: "Date", TYPE: "date", MEANING: "Date of the first entry." },
            { NAME: "QRFCUZEIT", TITLE: "Time", TYPE: "time", MEANING: "Time of the first entry." },
            { NAME: "ERRMESS", TITLE: "Error message", TYPE: "text", MEANING: "Error text of the queue." }
        ] }
    ],

    ASSUMPTIONS: [
        "What counts as an error queue is decided by the function module (state and its age limit TIME_DIFF, default 00:30:00); it is not re-evaluated here.",
        "Only queues of the logon client are selected (default CLIENT of the function module)."
    ],

    VERDICT: "FINDINGS when at least one queue is returned; OK when none; ERROR when the call fails."
};
