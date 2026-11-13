// Parameters of sm37\run.js (transaction sm37).
// A value that is the same on every system (for example * = all users) ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nsm37",
    // Job name filter (field BTCH2170-JOBNAME). SAP* = the SAP standard jobs. @fixed
    JOB_NAME: "SAP*",
    // Job creator filter (field BTCH2170-USERNAME). * = all users. @fixed
    USER_NAME: "*",
    // Earliest job date, user date format (field BTCH2170-FROM_DATE). Empty = no lower date limit. @fixed
    JOB_DATE_FROM: "",
    // Latest job date, user date format (field BTCH2170-TO_DATE). Empty = no upper date limit. @fixed
    JOB_DATE_TO: ""
};
