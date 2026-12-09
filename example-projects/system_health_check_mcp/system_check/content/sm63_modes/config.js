// Parameters of sm63_modes\run.js (transaction sm63, display of the operation mode timetable; read-only).
// A value that is the same on every system ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nsm63",
    // Number of time slots the timetable of the normal 24-hour operation shows (one per hour). Any other number is reported as a finding, because then the screen is not read completely. default in this config.js, same on every system @fixed
    SLOT_COUNT: 24
};
