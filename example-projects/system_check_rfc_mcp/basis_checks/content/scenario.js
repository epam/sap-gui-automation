// content\scenario.js - OPTIONAL: the tasks of this working folder in the order they run (one scenario per folder; more work = more tasks, or another folder).
// No logic and no data passing between tasks; each task also runs alone (runner.js <task>). One logon, shared parameters, one report.
// CONTENT file: identical on every system, no system-specific values (those go to system_parameters\<SID>\).
var SCENARIO = {
    NAME: "basis_checks",
    DESCRIPTION: "Basis health checks of one system, read-only: system information, short dumps, system log, qRFC and tRFC, locks, updates, jobs, spool, work processes, user sessions, inactive objects and operation modes.",

    // Run in this order. Each name is a folder next to this file (task.js + run.js).
    TASKS: ["sysinfo", "st22_dumps", "sm21_syslog", "smq1_outbound", "smq2_inbound", "sm58_trfc", "sm13_update", "sm12_locks", "sm37_jobs", "sp01_spool", "sm50_wp", "sm04_users", "inactive_objs", "opmodes", "instance_params", "rz10_profiles"],

    // The report (content\report.js) is built after the run when that file exists. Uncomment to switch it off.
    // REPORT: false,

    // Overrides for this scenario: NAME (every task that has it) or task.NAME (one task). Same on every system.
    PARAMS: {
        // "sm21_syslog.HOURS": 12
    },

    // Tool mode (contract 1, reference\tool-mode.md of the skill): what an AI client may do with this scenario once it is published as a tool.
    // The engine reads CONTRACT .. PUBLISH_ID and SELECT / AS_TOOLS / EXPOSE; FOR_AI, ITEM_NOTES, MEANING and EXPECTED_SECONDS are texts for the AI that reads the tool.
    TOOL: {
        CONTRACT: 1,
        NAME: "basis_checks",
        MODE: "read",
        SYSTEMS: ["DEV"],
        LOGON: "per_call",
        PUBLISH_ID: "20261215-122712",
        SELECT: ["sysinfo", "st22_dumps", "sm21_syslog", "smq1_outbound", "smq2_inbound", "sm58_trfc", "sm13_update", "sm12_locks", "sm37_jobs", "sp01_spool", "sm50_wp", "sm04_users", "inactive_objs", "opmodes", "instance_params", "rz10_profiles"],
        AS_TOOLS: "per_item",
        EXPOSE: [
            { NAME: "st22_dumps.DAYS", MIN: 1, MAX: 7, MEANING: "Short dumps: how many days to look at, today included (1 = today only). Default 1." },
            { NAME: "sm21_syslog.HOURS", MIN: 1, MAX: 48, MEANING: "System log: how many hours back from now. Default 24." },
            { NAME: "sm58_trfc.DAYS", MIN: 1, MAX: 7, MEANING: "tRFC calls in error: how many days to look at, today included (1 = today only). Default 1." },
            { NAME: "sm13_update.DAYS", MIN: 1, MAX: 7, MEANING: "Update records in error: how many days count as recent, today included. Default 1." },
            { NAME: "sm12_locks.MIN_AGE_MIN", MIN: 1, MAX: 1440, MEANING: "Locks: a lock older than this many minutes is a finding. Default 60." },
            { NAME: "sm37_jobs.DAYS", MIN: 1, MAX: 7, MEANING: "Cancelled jobs: how many days to look at, today included (1 = today only). Default 1." },
            { NAME: "sp01_spool.DAYS", MIN: 1, MAX: 7, MEANING: "Spool requests in error: how many days to look at, today included (1 = today only). Default 1." },
            { NAME: "sm50_wp.MAX_RUN_SEC", MIN: 10, MAX: 86400, MEANING: "Work processes: one that has been running longer than this many seconds is a finding. Default 600." },
            { NAME: "sm04_users.MAX_MEM_MB", MIN: 100, MAX: 100000, MEANING: "User sessions: a session that uses more than this many megabytes of memory is a finding. Default 2000." }
        ],
        FOR_AI: "Looks at one SAP system for current problems and reports what a Basis person would check: short dumps, system log, qRFC and tRFC errors, update errors, old locks, cancelled jobs, spool errors, work processes, user sessions with high memory, inactive objects and operation modes. A finding is something for a person to look at, not a verdict. The system information check reports versions only. Two checks only read profile parameters, as a basis for any analysis of profile settings, and judge no value: instance_params gives the view of the running instance the logon runs on (every parameter, profile value and default, other servers not read), rz10_profiles gives the profiles stored in the database (DEFAULT and every instance profile, only the parameters written in them). The two views can differ, for example after a profile change without a restart.",
        ITEM_NOTES: {
            "sysinfo": "System data and software components with release and support package level (about 5 seconds). Information only, never a finding.",
            "st22_dumps": "Short dumps (ST22) of the window, with transaction and termination point where the system gives them; about 10 seconds. Any dump is a finding, however harmless. The job name is not available.",
            "sm21_syslog": "System log (SM21) of the window, errors and warnings; about 20 seconds, grows with the window.",
            "smq1_outbound": "Outbound qRFC queues (SMQ1) with errors or stopped; a snapshot of now.",
            "smq2_inbound": "Inbound qRFC queues (SMQ2) with errors or stopped; a snapshot of now.",
            "sm58_trfc": "Transactional RFC calls (SM58) in status SYSFAIL or CPICERR in the window. Any call is a finding.",
            "sm13_update": "Update records (SM13) that have an error entry; the number of recent ones is given. Any such record is a finding.",
            "sm12_locks": "Enqueue locks (SM12) of all clients and users; a lock older than the limit is a finding. Some system locks (bgRFC, timer daemon) are old by design. A snapshot of now.",
            "sm37_jobs": "Background jobs (SM37) that were cancelled in the window. Any cancelled job is a finding; the reason is not read.",
            "sp01_spool": "Spool requests (SP01) created in the window that have output requests with problems or errors.",
            "sm50_wp": "Work processes (SM50) of every application server; stopped ones and ones running too long are findings. A snapshot of now.",
            "sm04_users": "User sessions (SM04) of every application server with their memory; a session above the limit is a finding. A snapshot of now.",
            "inactive_objs": "Inactive repository objects of all users (table DWINACTIV). Any inactive object is a finding.",
            "opmodes": "Operation modes (SM63): timetable entries that name an undefined mode, and gaps in the normal timetable.",
            "instance_params": "Profile parameters as the running instance the logon runs on reports them (the view of report RSPARAM, not the RZ10 database copy): about 2000 rows with value, profile value and default, variables replaced, in the dataset file. Information only, never a finding. Other application servers are not read. Whether a dynamic change made in RZ11 shows here is not verified.",
            "rz10_profiles": "Profiles stored in the database as RZ10 maintains them (DEFAULT and every instance profile, newest version, also of servers that no longer exist) and the parameters written in each, values as written with variables not replaced, in the dataset files. Information only, never a finding. Parameters at their default are not listed; the profile files on the servers are not read."
        },
        EXPECTED_SECONDS: 60
    }
};
