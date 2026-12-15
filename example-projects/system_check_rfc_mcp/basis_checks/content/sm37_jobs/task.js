// content\sm37_jobs\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sm37_jobs",
    TITLE: "SM37 - cancelled background jobs",
    DESCRIPTION: "Lists the background jobs in status cancelled (aborted) that ended or were changed in the last DAYS days (today and the days before).",

    PARAMS: [
        { NAME: "DAYS", TYPE: "number", DEFAULT: 1, KIND: "tunable default", MEANING: "Window in days: today and the (DAYS - 1) days before it, in system time." }
    ],

    FUNCTION_MODULES: [
        { NAME: "RFC_READ_TABLE", ACCESS: "read", PURPOSE: "read table TBTCO (job headers): the cancelled jobs, and the jobs started in the window, with a short field list" },
        { NAME: "SUPA_GET_SYSTEM_DATE_TIME", ACCESS: "read", PURPOSE: "the current date and time of the system, to compute the window" },
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "the time zone of the system, to label its times" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "status_counts", TITLE: "Jobs started in the window, per status", PRIMARY: true, COLUMNS: [
            { NAME: "STATUS", TITLE: "Status", TYPE: "text", MEANING: "Status letter of the job in table TBTCO." },
            { NAME: "MEANING", TITLE: "Meaning", TYPE: "text", MEANING: "A cancelled, F finished, R active, S released, Y ready, P scheduled; empty for a letter this check does not know." },
            { NAME: "JOBS", TITLE: "Jobs", TYPE: "number", MEANING: "Number of job runs that started in the window with this status." }
        ] },
        { ID: "jobs_started", TITLE: "Jobs started in the window (all statuses)", PRIMARY: false, COLUMNS: [
            { NAME: "JOBNAME", TITLE: "Job name", TYPE: "text", MEANING: "Name of the background job." },
            { NAME: "JOBCOUNT", TITLE: "Job ID", TYPE: "text", MEANING: "Job number that tells jobs of the same name apart." },
            { NAME: "USER", TITLE: "Scheduled by", TYPE: "text", MEANING: "User that scheduled the job." },
            { NAME: "STATUS", TITLE: "Status", TYPE: "text", MEANING: "Status letter of the job (see status_counts)." },
            { NAME: "START_DATE", TITLE: "Start date", TYPE: "date", MEANING: "Date the job started (system time)." },
            { NAME: "START_TIME", TITLE: "Start time", TYPE: "time", MEANING: "Time the job started (system time)." },
            { NAME: "END_DATE", TITLE: "End date", TYPE: "date", MEANING: "Date the job ended (system time); empty while it runs." },
            { NAME: "END_TIME", TITLE: "End time", TYPE: "time", MEANING: "Time the job ended (system time)." }
        ] },        { ID: "jobs", TITLE: "Cancelled jobs", PRIMARY: true, COLUMNS: [
            { NAME: "JOBNAME", TITLE: "Job name", TYPE: "text", MEANING: "Name of the background job." },
            { NAME: "JOBCOUNT", TITLE: "Job ID", TYPE: "text", MEANING: "Job number that tells jobs of the same name apart." },
            { NAME: "USER", TITLE: "Scheduled by", TYPE: "text", MEANING: "User that scheduled the job." },
            { NAME: "START_DATE", TITLE: "Start date", TYPE: "date", MEANING: "Date the job started (system time); empty when it never started." },
            { NAME: "START_TIME", TITLE: "Start time", TYPE: "time", MEANING: "Time the job started." },
            { NAME: "END_DATE", TITLE: "End date", TYPE: "date", MEANING: "Date the job ended (system time)." },
            { NAME: "END_TIME", TITLE: "End time", TYPE: "time", MEANING: "Time the job ended." },
            { NAME: "CHANGED", TITLE: "Last changed", TYPE: "date", MEANING: "Date of the last change of the job header." }
        ] }
    ],

    ASSUMPTIONS: [
        "Status A in table TBTCO is a cancelled job. The job log is not read, so the reason is not shown.",
        "A job belongs to the window when its end date or the date of its last change is in the window.",
        "The list is limited to 5000 rows; a result of that size is reported as incomplete.",
        "The reason a job was cancelled is not read: the job log is not read by this check, so the dataset has the job, the user and the times only.",
        "The jobs started in the window are context for tracing a dump or an error to the job that ran at that time; they never change the status."
    ],

    VERDICT: "FINDINGS when at least one cancelled job is in the window; OK when there is none; ERROR when a call fails."
};
