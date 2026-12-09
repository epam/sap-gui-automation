// content\sm21_syslog\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sm21_syslog",
    TITLE: "SM21 - system log",
    DESCRIPTION: "Reads the system log of every application server for the last HOURS hours and lists the problem lines grouped by message type.",

    PARAMS: [
        { NAME: "HOURS", TYPE: "number", DEFAULT: 24, KIND: "tunable default", MEANING: "Window in hours, counted back from now on the clock of the application server." },
        { NAME: "CLOCK_OFFSET_MINUTES", TYPE: "number", DEFAULT: 0, KIND: "system-specific", MEANING: "System clock minus the clock of this PC, in minutes (positive when the system is ahead). The log is read in system time." }
    ],

    FUNCTION_MODULES: [
        { NAME: "TH_SERVER_LIST", ACCESS: "read", PURPOSE: "the application servers (instances) of the system" },
        { NAME: "RSLG_READ_SLG", ACCESS: "read", PURPOSE: "system log lines of one instance for a time window" }
    ],

    DATASETS: [
        { ID: "groups", TITLE: "Problem lines by message type", PRIMARY: true, COLUMNS: [
            { NAME: "INSTANCE", TITLE: "Instance", TYPE: "text", MEANING: "Application server whose log was read." },
            { NAME: "CLASS", TITLE: "Class", TYPE: "text", MEANING: "First character of the line type: the problem class (a letter)." },
            { NAME: "MSGID", TITLE: "Message", TYPE: "text", MEANING: "Message ID: the last three characters of the line type." },
            { NAME: "LINES", TITLE: "Lines", TYPE: "number", MEANING: "Number of problem lines of this type (log lines, not messages)." },
            { NAME: "FIRST", TITLE: "First", TYPE: "timestamp", MEANING: "Time of the first such line (system time)." },
            { NAME: "LAST", TITLE: "Last", TYPE: "timestamp", MEANING: "Time of the last such line (system time)." },
            { NAME: "USERS", TITLE: "Users", TYPE: "text", MEANING: "Up to five users that appear in these lines." },
            { NAME: "EXAMPLE", TITLE: "Example text", TYPE: "text", MEANING: "Text of the first line of this type that has one." }
        ] },
        { ID: "problem_lines", TITLE: "All problem lines", PRIMARY: false, COLUMNS: [
            { NAME: "INSTANCE", TITLE: "Instance", TYPE: "text", MEANING: "Application server whose log was read." },
            { NAME: "TYPE", TITLE: "Type", TYPE: "text", MEANING: "Line type: problem class (one character) plus message ID (three characters)." },
            { NAME: "TIME", TITLE: "Time", TYPE: "timestamp", MEANING: "Time of the line (system time)." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User of the work process." },
            { NAME: "TCODE", TITLE: "Transaction", TYPE: "text", MEANING: "Transaction code, when there is one." },
            { NAME: "PROGRAM", TITLE: "Program", TYPE: "text", MEANING: "Program that wrote the line." },
            { NAME: "CLIENT", TITLE: "Client", TYPE: "text", MEANING: "Client of the session." },
            { NAME: "TEXT", TITLE: "Text", TYPE: "text", MEANING: "Message data of the line." }
        ] }
    ],

    ASSUMPTIONS: [
        "A line counts as a problem when the first character of its type is not blank (blank = information such as logons, job changes, dump cleanup; a letter = problem class). This is inferred from samples and not verified: compare the number of problem lines with SM21 for the same window with the 'problems only' filter.",
        "Counts are log lines. A message with a long text uses several lines (&a, &b, &c), so the number of messages is lower.",
        "The function returns at most 200000 lines per call; a result of that size is treated as truncated and reported as an error.",
        "Only the application servers returned by TH_SERVER_LIST (active servers) are read."
    ],

    VERDICT: "FINDINGS when at least one problem line is found; OK when none; ERROR when a call fails or a result reaches the 200000 line limit."
};
