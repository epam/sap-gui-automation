// Parameters of sm12\run.js (transaction sm12).
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen; added if the recording had none).
    TRANSACTION: "/nsm12",
    // Client filter of the lock list (field ENQ_LOCK_FILTER-CLIENT). * = all clients. @fixed
    LOCK_CLIENT: "*",
    // User name filter of the lock list (field ENQ_LOCK_FILTER-USERNAME). * = all users. @fixed
    LOCK_USER: "*"
};
