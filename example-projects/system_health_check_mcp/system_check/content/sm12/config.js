// Parameters of sm12\run.js (transaction sm12).
// A value that is the same on every system (for example * = all users) ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nsm12",
    // Client filter of the lock list (field ENQ_LOCK_FILTER-CLIENT), also {LOCK_CLIENT} of check.js. * = all clients. default in this config.js, same on every system @fixed
    LOCK_CLIENT: "*",
    // User name filter of the lock list (field ENQ_LOCK_FILTER-USERNAME). * = all users. default in this config.js, same on every system @fixed
    LOCK_USER: "*"
};
