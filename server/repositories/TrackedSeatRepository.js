import {
  sqliteSaveTrackedSeats,
  sqliteGetTrackedSeats,
  sqliteRemoveTrackedSeat,
} from "../sqliteDb.js";

export class TrackedSeatRepository {
  saveTrackedSeats(studentId, seats = []) {
    sqliteSaveTrackedSeats(studentId, seats);
  }

  getTrackedSeats(studentId) {
    return sqliteGetTrackedSeats(studentId);
  }

  removeTrackedSeat(studentId, courseCode, secNumber) {
    sqliteRemoveTrackedSeat(studentId, courseCode, secNumber);
  }
}
