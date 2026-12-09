// Second fixture task of the offline tests of tool mode: it has no parameters.
var TASK = {
    ID: "tool_second",
    TITLE: "Tool second",
    DESCRIPTION: "Second fixture task, never run against SAP.",
    PARAMS: [],
    FUNCTION_MODULES: [
        { NAME: "RFC_SYSTEM_INFO", ACCESS: "read", PURPOSE: "fixture" }
    ],
    DATASETS: [],
    ASSUMPTIONS: [],
    VERDICT: "Fixture."
};
