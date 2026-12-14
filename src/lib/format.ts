/** Formats a UTC "YYYY-MM-DD HH:MM:SS" string from SQLite in the local timezone. */
export const formatUtc = (utc: string) =>
  new Date(utc.replace(" ", "T") + "Z").toLocaleString("vi-VN");
