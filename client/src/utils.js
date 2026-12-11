// Real-time validation shared by the booking form (and unit tested)
export function validateBooking({ start, end }, now = new Date()) {
  const errors = {};
  if (!start) errors.start = 'Choose a start time';
  if (!end) errors.end = 'Choose an end time';
  if (start && end) {
    const s = new Date(start);
    const e = new Date(end);
    if (e <= s) errors.end = 'End time must be after start time';
    else if ((e - s) / 36e5 > 4) errors.end = 'Maximum booking length is 4 hours';
    if (s < now) errors.start = 'Start time cannot be in the past';
  }
  return errors;
}

export const fmtDateTime = (d) =>
  new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export const startOfWeek = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - x.getDay());
  return x;
};

// value for <input type="datetime-local">
export const toLocalInput = (d) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 16);
};
