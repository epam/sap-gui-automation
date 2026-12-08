// Parameters of rz12\run.js (transaction rz12). Nothing to adjust.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nrz12",
    // {INSTANCES} of check.js: the instance names of this system, a list that sm51 exports at run time (scenario.js: input: { INSTANCES: "sm51.INSTANCES" }).
    // Not a value anyone types: it is read from the system. In a check the list is shown as its values joined by commas.
    INSTANCES: []
};
