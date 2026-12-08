// Fixture of the offline tests of tool mode (RFC engine). Nothing here is ever run against SAP.
var SCENARIO = {
    NAME: "fixture",
    DESCRIPTION: "Fixture of the offline tests of tool mode.",
    TASKS: ["tool_demo", "tool_second"],
    PARAMS: {},
    TOOL: {
        CONTRACT: 1,
        NAME: "fixture_tool",
        MODE: "read",
        SYSTEMS: ["DEV"],
        LOGON: "per_call",
        PUBLISH_ID: "fixture-1",
        SELECT: ["tool_demo", "tool_second"],
        EXPOSE: [
            { NAME: "tool_demo.DAYS", MIN: 1, MAX: 7 },
            { NAME: "tool_demo.HOURS", MIN: 1, MAX: 48 },
            { NAME: "tool_demo.LABEL", PATTERN: "^[A-Za-z0-9 _-]{1,20}$" }
        ]
    }
};
