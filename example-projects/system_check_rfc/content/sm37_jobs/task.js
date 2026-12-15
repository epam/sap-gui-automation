// content\sm37_jobs\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sm37_jobs",
    TITLE: "SM37 - cancelled background jobs",
    DESCRIPTION: "Lists the background jobs in status cancelled (aborted) that ended or were changed in the last DAYS days (today and the days before).",

    PARAMS: [
        { NAME: "DAYS", TYPE: "number", DEFAULT: 1, KIND: "tunable default", MEANING: "Window in days: today and the (DAYS - 1) days before it, in system time." }
    ],

    FUNCTION_MODULES: [
        { NAME: "RFC_READ_TABLE", ACCESS: "read", PURPOSE: "read table TBTCO (job headers) for status cancelled, with a short field list" },
        { NAME: "SUPA_GET_SYSTEM_DATE_TIME", ACCESS: "read", PURPOSE: "the current date and time of the system, to compute the window" }
    ],

    DATASETS: [
        { ID: "jobs", TITLE: "Cancelled jobs", PRIMARY: true, COLUMNS: [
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
        "The list is limited to 5000 rows; a result of that size is reported as incomplete."
    ],

    VERDICT: "FINDINGS when at least one cancelled job is in the window; OK when there is none; ERROR when a call fails."
};
