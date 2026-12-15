// content\sm04_users\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sm04_users",
    TITLE: "SM04 - user sessions and memory",
    DESCRIPTION: "Lists the user sessions of every application server with their memory use and flags the sessions that use more than MAX_MEM_MB megabytes.",

    PARAMS: [
        { NAME: "MAX_MEM_MB", TYPE: "number", DEFAULT: 2000, KIND: "tunable default", MEANING: "A session that uses more than this many megabytes of memory is a finding." }
    ],

    FUNCTION_MODULES: [
        { NAME: "TH_SERVER_LIST", ACCESS: "read", PURPOSE: "the application servers (the sessions are kept per server)" },
        { NAME: "/SDF/MON_USER_MEMORY", ACCESS: "read", PURPOSE: "the sessions (user contexts) of one application server with their memory use" },
        { NAME: "SUPA_GET_SYSTEM_DATE_TIME", ACCESS: "read", PURPOSE: "the current date and time of the system, to give the reader the system time to compare with" },
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "the time zone of the system, to label its times" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "sessions", TITLE: "User sessions", PRIMARY: true, COLUMNS: [
            { NAME: "SERVER", TITLE: "Server", TYPE: "text", MEANING: "Application server (instance name)." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User of the session; empty for sessions without a user (for example some RFC sessions)." },
            { NAME: "TCODE", TITLE: "Transaction", TYPE: "text", MEANING: "Transaction of the session. Filled for dialog (GUI) sessions; empty for RFC, batch and system sessions, which have a program instead." },
            { NAME: "TYPE", TITLE: "Session type", TYPE: "text", MEANING: "For example GUI, HTTP, Sync. RFC, SYSTEM." },
            { NAME: "MEMORY_MB", TITLE: "Memory (MB)", TYPE: "number", MEANING: "Total memory of the session in megabytes (MEMSUMKB / 1024)." },
            { NAME: "TERMINAL", TITLE: "Terminal", TYPE: "text", MEANING: "Terminal or client computer of the session." },
            { NAME: "PROGRAM", TITLE: "Program", TYPE: "text", MEANING: "Program that runs in the session." },
            { NAME: "LAST_ACTIVITY", TITLE: "Last activity", TYPE: "text", MEANING: "Time of the session as the function module returns it (day.month.year hour:minute:second), in the time zone of the logon user and NOT in system time." },
            { NAME: "OVER", TITLE: "Over limit", TYPE: "text", MEANING: "yes when the memory is above MAX_MEM_MB." }
        ] }
    ],

    ASSUMPTIONS: [
        "The memory is the total (MEMSUMKB) the function module returns for the session; extended and heap memory are not told apart.",
        "A session is one row of the function's answer; a user with several modes has several rows.",
        "The list is a snapshot of now.",
        "The time of a session is given in the time zone of the logon user, not in system time (seen on the sandbox: two hours behind the system clock); the zone of the logon user is not read."
    ],

    VERDICT: "FINDINGS when a session uses more than MAX_MEM_MB megabytes; OK otherwise; ERROR when a server's sessions cannot be read."
};
