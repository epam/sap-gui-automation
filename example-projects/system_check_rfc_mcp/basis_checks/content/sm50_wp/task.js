// content\sm50_wp\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sm50_wp",
    TITLE: "SM50 - work processes",
    DESCRIPTION: "Lists the work processes of every application server and flags those that are stopped or have been running longer than MAX_RUN_SEC seconds.",

    PARAMS: [
        { NAME: "MAX_RUN_SEC", TYPE: "number", DEFAULT: 600, KIND: "tunable default", MEANING: "A work process that has been running longer than this many seconds is a finding." }
    ],

    FUNCTION_MODULES: [
        { NAME: "TH_SERVER_LIST", ACCESS: "read", PURPOSE: "the application servers (the work process list is kept per server)" },
        { NAME: "TH_WPINFO", ACCESS: "read", PURPOSE: "the work process list of one application server, as SM50 shows it" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "work_processes", TITLE: "Work processes", PRIMARY: true, COLUMNS: [
            { NAME: "SERVER", TITLE: "Server", TYPE: "text", MEANING: "Application server (instance name)." },
            { NAME: "NO", TITLE: "No.", TYPE: "number", MEANING: "Index of the work process on the server." },
            { NAME: "TYPE", TITLE: "Type", TYPE: "text", MEANING: "DIA dialog, BGD background, UPD update, UP2 update 2, SPO spool, ENQ enqueue." },
            { NAME: "PID", TITLE: "PID", TYPE: "text", MEANING: "Process id on the host." },
            { NAME: "STATUS", TITLE: "Status", TYPE: "text", MEANING: "Waiting, Running, On Hold, Stopped ... as SM50 shows it." },
            { NAME: "ELAPSED_SEC", TITLE: "Running (s)", TYPE: "number", MEANING: "Seconds the work process has been in the current request; empty when it is waiting." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User of the current request." },
            { NAME: "CLIENT", TITLE: "Client", TYPE: "text", MEANING: "Client of the current request." },
            { NAME: "PROGRAM", TITLE: "Program", TYPE: "text", MEANING: "Program of the current request." },
            { NAME: "ACTION", TITLE: "Action", TYPE: "text", MEANING: "What the work process does (for example sequential read)." },
            { NAME: "TABLE", TITLE: "Table", TYPE: "text", MEANING: "Table it works on." },
            { NAME: "WAIT_REASON", TITLE: "Reason", TYPE: "text", MEANING: "Why the work process waits or is on hold." },
            { NAME: "FINDING", TITLE: "Finding", TYPE: "text", MEANING: "stopped or long running when the work process is a finding." }
        ] }
    ],

    ASSUMPTIONS: [
        "A work process is stopped when its status text starts with Stop, Kill or End; the statuses seen on the sandbox were Waiting, Running and On Hold. On Hold is normal (for example a background process that waits for a job) and is not a finding.",
        "The running time is the elapsed time the system returns for the current request; a work process that waits has none.",
        "The list is a snapshot of now."
    ],

    VERDICT: "FINDINGS when a work process is stopped or has been running longer than MAX_RUN_SEC seconds; OK otherwise; ERROR when a server's list cannot be read."
};
