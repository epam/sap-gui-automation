// Fixture of the offline tests of tool mode (GUI engine). Nothing here is ever run against SAP.
var SCENARIO = {
    NAME: "fixture",
    DESCRIPTION: "Fixture of the offline tests of tool mode.",
    PARAMS: {},
    TOOL: {
        CONTRACT: 1,
        NAME: "fixture_tool",
        MODE: "read",
        SYSTEMS: ["DEV"],
        LOGON: "open_session",
        PUBLISH_ID: "fixture-1",
        SCREENSHOTS: false,
        EXPOSE: [
            { NAME: "DATE_FROM", PATTERN: "^@today(-[0-9]{1,2})?$" },
            { NAME: "DAYS", MIN: 1, MAX: 7 }
        ]
    },
    STEPS: [
        { step: "demo_a", onError: "continue" }
    ]
};
