// Parameters of st22\run.js (transaction st22).
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen; added if the recording had none).
    TRANSACTION: "/nst22",
    // Start of the dump date range, format yyyymmdd (field S_DATUM-LOW, picked in the F4 calendar). The date of the recording: a scenario that runs this step
    // overrides it with a relative window, params: { DATE_FROM: "@today-7:yyyymmdd" } (the calendar needs yyyymmdd whatever the user date format is).
    DATE_FROM: "20261101",
    // End of the dump date range, format yyyymmdd (field S_DATUM-HIGH, picked in the F4 calendar). The date of the recording: params: { DATE_TO: "@today:yyyymmdd" } in the scenario.
    DATE_TO: "20261107",
    // End of the dump time range, format hh:mm:ss (field S_UZEIT-HIGH).
    TIME_TO: "23:00:00",
    // User name filter (field S_UNAME-LOW). Empty string = all users. @fixed
    USER_NAME: ""
};
