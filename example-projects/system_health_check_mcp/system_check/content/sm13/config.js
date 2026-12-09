// Parameters of sm13\run.js (transaction sm13).
// A value that is the same on every system (for example * = all users) ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nsm13",
    // Client filter of the update requests (field SEL_CLIENT). * = all clients. default in this config.js, same on every system @fixed
    UPDATE_CLIENT: "*",
    // User filter of the update requests (field SEL_USER). * = all users. default in this config.js, same on every system @fixed
    UPDATE_USER: "*",
    // From date of the update requests, user date format (field FROM_DATE). Empty = no lower date limit. default in this config.js, same on every system @fixed
    UPDATE_DATE_FROM: "",
    // To date of the update requests, user date format (field TO_DATE). Empty = no upper date limit. default in this config.js, same on every system @fixed
    UPDATE_DATE_TO: "",
    // From time, hh:mm:ss (field FROM_TIME). default in this config.js, same on every system @fixed
    TIME_FROM: "00:00:00",
    // To time, hh:mm:ss (field TO_TIME). default in this config.js, same on every system @fixed
    TIME_TO: "00:00:00"
};
