// content\sysinfo\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "sysinfo",
    TITLE: "System information and software components",
    DESCRIPTION: "Reports the system data (release, database, kernel, host) and the installed software components with release and support package level; information only.",

    PARAMS: [],

    FUNCTION_MODULES: [
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "system id, host, release, database, operating system, kernel" },
        { NAME: "SUPA_GET_SYSTEM_DATE_TIME", ACCESS: "read", PURPOSE: "the current date and time of the system" },
        { NAME: "/SDF/SWCM_GET_SYSTEM_INFO", ACCESS: "read", PURPOSE: "software components (table CVERS) with their texts" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "system", TITLE: "System", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "What the value describes." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The value as the system returned it (an empty value means the system did not return the field)." }
        ] },
        { ID: "components", TITLE: "Software components", PRIMARY: true, COLUMNS: [
            { NAME: "COMPONENT", TITLE: "Component", TYPE: "text", MEANING: "Software component (CVERS-COMPONENT)." },
            { NAME: "RELEASE", TITLE: "Release", TYPE: "text", MEANING: "Release of the component (CVERS-RELEASE)." },
            { NAME: "SP_LEVEL", TITLE: "Support package level", TYPE: "text", MEANING: "Support package level (CVERS-EXTRELEASE)." },
            { NAME: "TYPE", TITLE: "Type", TYPE: "text", MEANING: "Component type (CVERS-COMP_TYPE)." },
            { NAME: "DESCRIPTION", TITLE: "Description", TYPE: "text", MEANING: "Text of the component in English." }
        ] }
    ],

    ASSUMPTIONS: [
        "The fields of the system structure other than system id, host, release, database and operating system are read by name and not verified on every release; a value that is empty was not returned.",
        "The component list is the content of table CVERS as /SDF/SWCM_GET_SYSTEM_INFO returns it (a function of the ST-PI add-on)."
    ],

    VERDICT: "OK when both calls answer; never FINDINGS (information only); ERROR when a call fails."
};
