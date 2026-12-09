// Fixture task of the offline tests of tool mode: the parameters cover a number, a text and a system-specific value.
var TASK = {
    ID: "tool_demo",
    TITLE: "Tool demo",
    DESCRIPTION: "Fixture task, never run against SAP.",
    PARAMS: [
        { NAME: "DAYS", TYPE: "number", DEFAULT: 1, KIND: "tunable default", MEANING: "window in days" },
        { NAME: "HOURS", TYPE: "number", DEFAULT: 24, KIND: "tunable default", MEANING: "window in hours" },
        { NAME: "LABEL", TYPE: "text", DEFAULT: "none", KIND: "tunable default", MEANING: "free text label" },
        { NAME: "OFFSET", TYPE: "number", DEFAULT: 0, KIND: "system-specific", MEANING: "clock offset of the system in minutes" }
    ],
    FUNCTION_MODULES: [
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "fixture" }
    ],
    DATASETS: [],
    ASSUMPTIONS: [],
    VERDICT: "Fixture."
};
