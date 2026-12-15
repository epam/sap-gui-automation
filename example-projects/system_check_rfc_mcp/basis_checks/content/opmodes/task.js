// content\opmodes\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "opmodes",
    TITLE: "SM63 - operation modes and timetable",
    DESCRIPTION: "Checks the operation mode timetable (table BTCOMSET) against the defined operation modes (table TPFBA): undefined operation modes and gaps in the normal timetable.",

    PARAMS: [],

    FUNCTION_MODULES: [
        { NAME: "RFC_READ_TABLE", ACCESS: "read", PURPOSE: "read the tables TPFBA (operation modes) and BTCOMSET (timetable) with a short field list" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "timetable", TITLE: "Timetable", PRIMARY: true, COLUMNS: [
            { NAME: "SET", TITLE: "Set", TYPE: "text", MEANING: "Name of the timetable set (%_NORMAL is the normal operation, others are exceptions)." },
            { NAME: "FROM_DATE", TITLE: "From date", TYPE: "text", MEANING: "Start date of the entry; empty for the normal timetable." },
            { NAME: "FROM_TIME", TITLE: "From time", TYPE: "text", MEANING: "Time the operation mode starts (HHMMSS)." },
            { NAME: "TO_DATE", TITLE: "To date", TYPE: "text", MEANING: "End date of the entry." },
            { NAME: "TO_TIME", TITLE: "To time", TYPE: "text", MEANING: "End time of the entry (HHMMSS); 000000 means until the next entry." },
            { NAME: "MODE", TITLE: "Operation mode", TYPE: "text", MEANING: "Operation mode that is switched to." },
            { NAME: "DEFINED", TITLE: "Defined", TYPE: "text", MEANING: "yes when the operation mode exists in table TPFBA, no when it does not." }
        ] },
        { ID: "modes", TITLE: "Defined operation modes", PRIMARY: false, COLUMNS: [
            { NAME: "NAME", TITLE: "Name", TYPE: "text", MEANING: "Name of the operation mode." },
            { NAME: "TYPE", TITLE: "Type", TYPE: "text", MEANING: "M maintenance, P production, T test." },
            { NAME: "DESCRIPTION", TITLE: "Description", TYPE: "text", MEANING: "Description of the operation mode." }
        ] }
    ],

    ASSUMPTIONS: [
        "The layout of table BTCOMSET (a start time and an end time per entry, one set %_NORMAL for the normal timetable) is inferred from the one entry of the sandbox; an end time of 000000 is read as 'until the next entry'.",
        "A gap is a time of the day without an operation mode: the first entry of %_NORMAL does not start at 00:00:00, or an entry ends before the next one starts. Exception sets are checked only for undefined operation modes.",
        "A system without any %_NORMAL entry has no switching of operation modes at all; this is reported as a finding."
    ],

    VERDICT: "FINDINGS when a timetable entry names an operation mode that is not defined, when there is no %_NORMAL timetable, or when it has a gap; OK otherwise; ERROR when a call fails."
};
