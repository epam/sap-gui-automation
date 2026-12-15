// content\sm12_locks\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sm12_locks",
    TITLE: "SM12 - enqueue locks",
    DESCRIPTION: "Lists the enqueue locks of all clients and users and flags the locks that are older than MIN_AGE_MIN minutes.",

    PARAMS: [
        { NAME: "MIN_AGE_MIN", TYPE: "number", DEFAULT: 60, KIND: "tunable default", MEANING: "A lock older than this many minutes (system time) is a finding." }
    ],

    FUNCTION_MODULES: [
        { NAME: "ENQUEUE_READ", ACCESS: "read", PURPOSE: "the lock table, one row per lock" },
        { NAME: "SUPA_GET_SYSTEM_DATE_TIME", ACCESS: "read", PURPOSE: "the current date and time of the system, to compute the age of a lock" },
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "the time zone of the system, to label its times" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "locks", TITLE: "Locks", PRIMARY: true, COLUMNS: [
            { NAME: "TABLE", TITLE: "Lock object table", TYPE: "text", MEANING: "Granularity name: the table the lock is on (GNAME)." },
            { NAME: "ARGUMENT", TITLE: "Lock argument", TYPE: "text", MEANING: "Key values of the lock (GARG)." },
            { NAME: "MODE", TITLE: "Mode", TYPE: "text", MEANING: "Lock mode (GMODE): E exclusive, S shared, X exclusive not cumulative, O optimistic." },
            { NAME: "CLIENT", TITLE: "Client", TYPE: "text", MEANING: "Client of the lock (GCLIENT)." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User that holds the lock (GUNAME)." },
            { NAME: "TCODE", TITLE: "Transaction", TYPE: "text", MEANING: "Transaction in which the lock was set (GTCODE)." },
            { NAME: "HOST", TITLE: "Host", TYPE: "text", MEANING: "Application server that holds the lock (GTHOST)." },
            { NAME: "LOCKED_DATE", TITLE: "Date", TYPE: "date", MEANING: "Date the lock was set (GTDATE, system time)." },
            { NAME: "LOCKED_TIME", TITLE: "Time", TYPE: "time", MEANING: "Time the lock was set (GTTIME, system time)." },
            { NAME: "AGE_MIN", TITLE: "Age (min)", TYPE: "number", MEANING: "Minutes since the lock was set; empty when the system gave no date." },
            { NAME: "OLD", TITLE: "Older than limit", TYPE: "text", MEANING: "yes when the age is above MIN_AGE_MIN." }
        ] }
    ],

    ASSUMPTIONS: [
        "The filters of the function module are sent empty on purpose: its defaults would limit the answer to the client and the user of the logon.",
        "The locks of the application server the check is connected to are the locks of the system (one enqueue server).",
        "The age is computed from the date and time the lock table gives (GTDATE, GTTIME) and the clock of the system.",
        "Some locks are permanent by design (for example bgRFC server registration and the timer daemon of the system) and show up as old; whether a lock is a problem is for a person to judge."
    ],

    VERDICT: "FINDINGS when at least one lock is older than MIN_AGE_MIN minutes; OK otherwise (locks that are younger, or no locks); ERROR when a call fails or the lock table reports an error."
};
